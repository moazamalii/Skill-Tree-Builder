# Skill Tree Builder

A web app for planning real-life learning as a skill tree. Create topics, add
skills with prerequisites, mark skills as completed, and track your progress
with XP, levels, and a visual dependency graph.

## Features

- **Topics & Skills** — organize skills into topics (e.g. "Web Development").
- **Prerequisites** — define dependencies between skills; a skill can only be
  completed once its prerequisites are done. Circular dependencies are
  rejected.
- **Progress tracking** — mark skills complete/incomplete, with per-topic and
  overall completion percentages.
- **XP & Levels** — completed skills award XP; total XP determines your level.
- **Search** — find topics and skills by name or description.
- **Graph visualization** — view a topic's skill tree as an interactive graph
  (green = completed, blue = unlocked, grey = locked).

## Tech Stack

- **Backend:** Flask, Flask-SQLAlchemy, SQLite
- **Frontend:** Vanilla HTML/CSS/JS, [vis-network](https://visjs.github.io/vis-network/) for graph visualization

## Setup

```bash
python -m venv venv
venv\Scripts\activate        # on Windows
# source venv/bin/activate   # on macOS/Linux

pip install -r requirements.txt
```

## Running the app

```bash
python app.py
```

The app runs at http://127.0.0.1:5000/. The SQLite database (`skilltree.db`)
is created automatically on first run.

## Sample data

To populate the database with example topics and skills:

```bash
python seed.py
```

(This only runs if the database is currently empty.)

## REST API

All endpoints are prefixed with `/api`.

| Method | Endpoint                                   | Description                          |
|--------|---------------------------------------------|---------------------------------------|
| GET    | `/topics`                                   | List all topics                       |
| POST   | `/topics`                                   | Create a topic `{name, description}`  |
| GET    | `/topics/<id>`                              | Get a topic with its skills           |
| PUT    | `/topics/<id>`                              | Update a topic                        |
| DELETE | `/topics/<id>`                              | Delete a topic and its skills         |
| GET    | `/skills?topic_id=<id>`                     | List skills (optionally by topic)     |
| POST   | `/skills`                                   | Create a skill `{name, topic_id, description, xp}` |
| GET    | `/skills/<id>`                              | Get a skill                           |
| PUT    | `/skills/<id>`                              | Update a skill                        |
| DELETE | `/skills/<id>`                              | Delete a skill                        |
| POST   | `/skills/<id>/toggle`                       | Toggle a skill's completed status     |
| POST   | `/skills/<id>/prerequisites`                | Add a prerequisite `{prerequisite_id}`|
| DELETE | `/skills/<id>/prerequisites/<prereq_id>`    | Remove a prerequisite                 |
| GET    | `/search?q=<query>`                         | Search topics and skills              |
| GET    | `/stats`                                     | Overall and per-topic progress, XP, level |
| GET    | `/graph?topic_id=<id>`                      | Nodes/edges for graph visualization   |

## Project Structure

```
Skill-Tree-Builder/
├── app.py              # Flask app factory
├── extensions.py       # SQLAlchemy instance
├── models.py           # Topic and Skill models
├── seed.py             # Sample data loader
├── routes/
│   ├── api.py          # REST API blueprint
│   └── views.py        # Page routes
├── templates/
│   └── index.html      # Single-page UI
└── static/
    ├── css/style.css
    └── js/app.js
```
