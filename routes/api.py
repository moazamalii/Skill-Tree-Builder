from datetime import datetime, timezone

from flask import Blueprint, jsonify, request

from extensions import db
from models import Skill, Topic

api_bp = Blueprint('api', __name__)


# ---------- Topics ----------

@api_bp.route('/topics', methods=['GET'])
def get_topics():
    topics = Topic.query.order_by(Topic.name).all()
    return jsonify([t.to_dict() for t in topics])


@api_bp.route('/topics', methods=['POST'])
def create_topic():
    data = request.get_json(silent=True) or {}
    name = (data.get('name') or '').strip()
    if not name:
        return jsonify({'error': 'name is required'}), 400
    if Topic.query.filter_by(name=name).first():
        return jsonify({'error': 'a topic with this name already exists'}), 409

    topic = Topic(name=name, description=(data.get('description') or '').strip())
    db.session.add(topic)
    db.session.commit()
    return jsonify(topic.to_dict()), 201


@api_bp.route('/topics/<int:topic_id>', methods=['GET'])
def get_topic(topic_id):
    topic = db.get_or_404(Topic, topic_id)
    return jsonify(topic.to_dict(include_skills=True))


@api_bp.route('/topics/<int:topic_id>', methods=['PUT'])
def update_topic(topic_id):
    topic = db.get_or_404(Topic, topic_id)
    data = request.get_json(silent=True) or {}

    if 'name' in data:
        name = (data['name'] or '').strip()
        if not name:
            return jsonify({'error': 'name cannot be empty'}), 400
        existing = Topic.query.filter_by(name=name).first()
        if existing and existing.id != topic.id:
            return jsonify({'error': 'a topic with this name already exists'}), 409
        topic.name = name

    if 'description' in data:
        topic.description = (data['description'] or '').strip()

    db.session.commit()
    return jsonify(topic.to_dict())


@api_bp.route('/topics/<int:topic_id>', methods=['DELETE'])
def delete_topic(topic_id):
    topic = db.get_or_404(Topic, topic_id)
    db.session.delete(topic)
    db.session.commit()
    return '', 204


# ---------- Skills ----------

@api_bp.route('/skills', methods=['GET'])
def get_skills():
    topic_id = request.args.get('topic_id', type=int)
    query = Skill.query
    if topic_id is not None:
        query = query.filter_by(topic_id=topic_id)
    skills = query.order_by(Skill.name).all()
    return jsonify([s.to_dict() for s in skills])


@api_bp.route('/skills', methods=['POST'])
def create_skill():
    data = request.get_json(silent=True) or {}
    name = (data.get('name') or '').strip()
    topic_id = data.get('topic_id')

    if not name or topic_id is None:
        return jsonify({'error': 'name and topic_id are required'}), 400

    topic = db.session.get(Topic, topic_id)
    if topic is None:
        return jsonify({'error': 'topic not found'}), 404

    try:
        xp = max(0, int(data.get('xp', 10)))
    except (TypeError, ValueError):
        return jsonify({'error': 'xp must be an integer'}), 400

    skill = Skill(
        name=name,
        topic_id=topic.id,
        description=(data.get('description') or '').strip(),
        xp=xp,
    )
    db.session.add(skill)
    db.session.commit()
    return jsonify(skill.to_dict()), 201


@api_bp.route('/skills/<int:skill_id>', methods=['GET'])
def get_skill(skill_id):
    skill = db.get_or_404(Skill, skill_id)
    return jsonify(skill.to_dict())


@api_bp.route('/skills/<int:skill_id>', methods=['PUT'])
def update_skill(skill_id):
    skill = db.get_or_404(Skill, skill_id)
    data = request.get_json(silent=True) or {}

    if 'name' in data:
        name = (data['name'] or '').strip()
        if not name:
            return jsonify({'error': 'name cannot be empty'}), 400
        skill.name = name

    if 'description' in data:
        skill.description = (data['description'] or '').strip()

    if 'xp' in data:
        try:
            skill.xp = max(0, int(data['xp']))
        except (TypeError, ValueError):
            return jsonify({'error': 'xp must be an integer'}), 400

    if 'topic_id' in data:
        topic = db.session.get(Topic, data['topic_id'])
        if topic is None:
            return jsonify({'error': 'topic not found'}), 404
        skill.topic_id = topic.id

    db.session.commit()
    return jsonify(skill.to_dict())


@api_bp.route('/skills/<int:skill_id>', methods=['DELETE'])
def delete_skill(skill_id):
    skill = db.get_or_404(Skill, skill_id)
    db.session.delete(skill)
    db.session.commit()
    return '', 204


@api_bp.route('/skills/<int:skill_id>/toggle', methods=['POST'])
def toggle_skill(skill_id):
    skill = db.get_or_404(Skill, skill_id)

    if not skill.completed:
        if not skill.prerequisites_met():
            missing = [p.name for p in skill.prerequisites if not p.completed]
            return jsonify({
                'error': 'prerequisites not completed',
                'missing_prerequisites': missing,
            }), 400
        skill.completed = True
        skill.completed_at = datetime.now(timezone.utc)
    else:
        completed_dependents = [d.name for d in skill.dependents if d.completed]
        if completed_dependents:
            return jsonify({
                'error': 'cannot mark incomplete: dependent skills are already completed',
                'dependents': completed_dependents,
            }), 400
        skill.completed = False
        skill.completed_at = None

    db.session.commit()
    return jsonify(skill.to_dict())


# ---------- Prerequisites ----------

@api_bp.route('/skills/<int:skill_id>/prerequisites', methods=['POST'])
def add_prerequisite(skill_id):
    skill = db.get_or_404(Skill, skill_id)
    data = request.get_json(silent=True) or {}
    prereq_id = data.get('prerequisite_id')

    if prereq_id is None:
        return jsonify({'error': 'prerequisite_id is required'}), 400
    if prereq_id == skill_id:
        return jsonify({'error': 'a skill cannot be its own prerequisite'}), 400

    prereq = db.session.get(Skill, prereq_id)
    if prereq is None:
        return jsonify({'error': 'prerequisite skill not found'}), 404

    if _creates_cycle(skill, prereq):
        return jsonify({'error': 'this would create a circular dependency'}), 400

    if prereq not in skill.prerequisites:
        skill.prerequisites.append(prereq)
        db.session.commit()

    return jsonify(skill.to_dict()), 201


@api_bp.route('/skills/<int:skill_id>/prerequisites/<int:prereq_id>', methods=['DELETE'])
def remove_prerequisite(skill_id, prereq_id):
    skill = db.get_or_404(Skill, skill_id)
    prereq = db.get_or_404(Skill, prereq_id)

    if prereq in skill.prerequisites:
        skill.prerequisites.remove(prereq)
        db.session.commit()

    return jsonify(skill.to_dict())


def _creates_cycle(skill, new_prereq):
    """Return True if making new_prereq a prerequisite of skill would create a cycle."""
    visited = set()
    stack = [new_prereq]
    while stack:
        current = stack.pop()
        if current.id == skill.id:
            return True
        if current.id in visited:
            continue
        visited.add(current.id)
        stack.extend(current.prerequisites)
    return False


# ---------- Search ----------

@api_bp.route('/search', methods=['GET'])
def search():
    q = (request.args.get('q') or '').strip()
    if not q:
        return jsonify({'topics': [], 'skills': []})

    like = f'%{q}%'
    topics = Topic.query.filter(Topic.name.ilike(like)).all()
    skills = Skill.query.filter(
        db.or_(Skill.name.ilike(like), Skill.description.ilike(like))
    ).all()

    return jsonify({
        'topics': [t.to_dict() for t in topics],
        'skills': [s.to_dict() for s in skills],
    })


# ---------- Stats ----------

XP_PER_LEVEL = 100


@api_bp.route('/stats', methods=['GET'])
def stats():
    skills = Skill.query.all()
    total = len(skills)
    completed = [s for s in skills if s.completed]
    total_xp = sum(s.xp for s in completed)

    level = total_xp // XP_PER_LEVEL + 1
    xp_into_level = total_xp % XP_PER_LEVEL

    by_topic = []
    for topic in Topic.query.order_by(Topic.name).all():
        topic_total = len(topic.skills)
        topic_done = sum(1 for s in topic.skills if s.completed)
        by_topic.append({
            'topic_id': topic.id,
            'name': topic.name,
            'total': topic_total,
            'completed': topic_done,
            'percent': round((topic_done / topic_total) * 100, 1) if topic_total else 0,
        })

    return jsonify({
        'total_skills': total,
        'completed_skills': len(completed),
        'percent_complete': round((len(completed) / total) * 100, 1) if total else 0,
        'total_xp': total_xp,
        'level': level,
        'xp_into_level': xp_into_level,
        'xp_for_next_level': XP_PER_LEVEL,
        'topics': by_topic,
    })


# ---------- Graph ----------

@api_bp.route('/graph', methods=['GET'])
def graph():
    topic_id = request.args.get('topic_id', type=int)
    query = Skill.query
    if topic_id is not None:
        query = query.filter_by(topic_id=topic_id)
    skills = query.all()
    skill_ids = {s.id for s in skills}

    nodes = [{
        'id': s.id,
        'label': s.name,
        'completed': s.completed,
        'topic_id': s.topic_id,
        'xp': s.xp,
        'unlocked': s.prerequisites_met(),
    } for s in skills]

    edges = []
    for s in skills:
        for p in s.prerequisites:
            if p.id in skill_ids:
                edges.append({'from': p.id, 'to': s.id})

    return jsonify({'nodes': nodes, 'edges': edges})
