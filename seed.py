"""Populate the database with sample topics and skills for demo purposes.

Run with: python seed.py
"""
from app import create_app
from extensions import db
from models import Skill, Topic

SAMPLE_DATA = {
    'Web Development': {
        'description': 'Build websites and web applications.',
        'skills': [
            ('HTML Basics', 'Structure web pages with semantic HTML.', 10, []),
            ('CSS Basics', 'Style pages with selectors, layout, and colors.', 10, ['HTML Basics']),
            ('Responsive Design', 'Build layouts that adapt to any screen size.', 20, ['CSS Basics']),
            ('JavaScript Fundamentals', 'Variables, functions, loops, and DOM manipulation.', 20, ['HTML Basics']),
            ('REST APIs', 'Consume and design RESTful HTTP APIs.', 30, ['JavaScript Fundamentals']),
            ('Flask Framework', 'Build backend services with Flask and SQLAlchemy.', 30, ['REST APIs']),
        ],
    },
    'Python Programming': {
        'description': 'Core Python language and tooling.',
        'skills': [
            ('Syntax & Data Types', 'Variables, strings, numbers, lists, dicts.', 10, []),
            ('Control Flow', 'Conditionals, loops, and comprehensions.', 10, ['Syntax & Data Types']),
            ('Functions & Modules', 'Write reusable functions and organize code into modules.', 15, ['Control Flow']),
            ('Object-Oriented Programming', 'Classes, inheritance, and encapsulation.', 25, ['Functions & Modules']),
            ('Testing with Pytest', 'Write unit tests and use fixtures.', 20, ['Functions & Modules']),
        ],
    },
    'Data Structures & Algorithms': {
        'description': 'Foundational CS concepts for problem solving.',
        'skills': [
            ('Arrays & Strings', 'Manipulate sequences and solve common problems.', 15, []),
            ('Linked Lists', 'Singly and doubly linked list operations.', 15, ['Arrays & Strings']),
            ('Stacks & Queues', 'LIFO/FIFO structures and use cases.', 15, ['Arrays & Strings']),
            ('Trees & Graphs', 'Traversals, BFS/DFS, and tree balancing.', 30, ['Stacks & Queues', 'Linked Lists']),
            ('Dynamic Programming', 'Memoization and tabulation techniques.', 35, ['Trees & Graphs']),
        ],
    },
}


def run():
    app = create_app()
    with app.app_context():
        if Topic.query.first():
            print('Database already has data. Aborting seed to avoid duplicates.')
            return

        for topic_name, topic_data in SAMPLE_DATA.items():
            topic = Topic(name=topic_name, description=topic_data['description'])
            db.session.add(topic)
            db.session.flush()

            skill_objs = {}
            for name, description, xp, _prereqs in topic_data['skills']:
                skill = Skill(topic_id=topic.id, name=name, description=description, xp=xp)
                db.session.add(skill)
                skill_objs[name] = skill

            db.session.flush()

            for name, _description, _xp, prereq_names in topic_data['skills']:
                for prereq_name in prereq_names:
                    skill_objs[name].prerequisites.append(skill_objs[prereq_name])

        db.session.commit()
        print('Seed data created successfully.')


if __name__ == '__main__':
    run()
