from extensions import db

skill_prerequisites = db.Table(
    'skill_prerequisites',
    db.Column('skill_id', db.Integer, db.ForeignKey('skill.id'), primary_key=True),
    db.Column('prerequisite_id', db.Integer, db.ForeignKey('skill.id'), primary_key=True),
)


class Topic(db.Model):
    __tablename__ = 'topic'

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False, unique=True)
    description = db.Column(db.Text, default='')
    skills = db.relationship('Skill', backref='topic', cascade='all, delete-orphan', lazy=True)

    def to_dict(self, include_skills=False):
        data = {
            'id': self.id,
            'name': self.name,
            'description': self.description,
            'skill_count': len(self.skills),
            'completed_count': sum(1 for s in self.skills if s.completed),
        }
        if include_skills:
            data['skills'] = [s.to_dict() for s in self.skills]
        return data


class Skill(db.Model):
    __tablename__ = 'skill'

    id = db.Column(db.Integer, primary_key=True)
    topic_id = db.Column(db.Integer, db.ForeignKey('topic.id'), nullable=False)
    name = db.Column(db.String(100), nullable=False)
    description = db.Column(db.Text, default='')
    xp = db.Column(db.Integer, default=10, nullable=False)
    completed = db.Column(db.Boolean, default=False, nullable=False)
    completed_at = db.Column(db.DateTime, nullable=True)

    prerequisites = db.relationship(
        'Skill',
        secondary=skill_prerequisites,
        primaryjoin=id == skill_prerequisites.c.skill_id,
        secondaryjoin=id == skill_prerequisites.c.prerequisite_id,
        backref=db.backref('dependents', lazy='dynamic'),
        lazy='dynamic',
    )

    def prerequisites_met(self):
        return all(p.completed for p in self.prerequisites)

    def to_dict(self):
        return {
            'id': self.id,
            'topic_id': self.topic_id,
            'name': self.name,
            'description': self.description,
            'xp': self.xp,
            'completed': self.completed,
            'completed_at': self.completed_at.isoformat() if self.completed_at else None,
            'prerequisites': [p.id for p in self.prerequisites],
            'prerequisites_met': self.prerequisites_met(),
        }
