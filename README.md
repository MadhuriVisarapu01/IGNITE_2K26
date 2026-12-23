# 🚨 RAKSHA AI 2.0
### Intelligent Emergency Command & Resource Optimization Platform

**AI-powered emergency reporting, intelligent incident prioritization, and real-time emergency resource allocation.**

[![Python](https://img.shields.io/badge/Python-3.10%2B-blue)](https://www.python.org/)
[![React](https://img.shields.io/badge/React-JavaScript-61DAFB)](https://react.dev/)
[![FastAPI](https://img.shields.io/badge/FastAPI-Backend-009688)](https://fastapi.tiangolo.com/)
[![Firebase](https://img.shields.io/badge/Firebase-Database-orange)](https://firebase.google.com/)
[![AI](https://img.shields.io/badge/AI-Machine%20Learning-purple)](https://scikit-learn.org/)

---

## 📌 Overview

RAKSHA AI 2.0 is an intelligent emergency management and command platform designed to improve emergency response coordination during accidents, fires, medical emergencies, floods, and other critical situations.

The platform uses Artificial Intelligence, Machine Learning, geolocation, and mathematical optimization to analyse emergency reports, estimate incident urgency, detect duplicate reports, and recommend the most suitable emergency resources.

Unlike traditional emergency reporting systems, RAKSHA AI 2.0 considers multiple incidents simultaneously and helps command-centre operators make informed resource allocation decisions.

**Our mission:** Reduce emergency response delays through intelligent decision support, better coordination, and efficient resource utilization.

## 🎯 Problem Statement

During large-scale emergencies, multiple incidents may occur simultaneously while emergency resources such as ambulances and rescue teams remain limited.

Traditional approaches can face challenges such as:

- Delayed emergency reporting and communication.
- Difficulty prioritizing multiple incidents.
- Inefficient allocation of limited emergency resources.
- Duplicate reports for the same incident.
- Lack of real-time incident visibility.
- Poor coordination between citizens, volunteers, and emergency teams.
- Limited analytical information for command-centre decisions.

## 💡 Our Solution

RAKSHA AI 2.0 provides a centralized intelligent emergency command system.

It connects citizens, emergency operators, responders, and community volunteers through a unified platform.

The system:

1. Collects emergency reports through text, voice, and images.
2. Analyses submitted information using AI and ML.
3. Identifies possible duplicate emergency reports.
4. Calculates incident urgency using configurable factors.
5. Uses Google OR-Tools to recommend suitable resource allocation.
6. Displays incidents and resources on an interactive map.
7. Supports community responder coordination.
8. Provides performance analytics for emergency operations.

## ⭐ Key Features

### 1. AI-Powered Emergency Reporting
- Citizens can submit emergency reports.
- Supports incident descriptions, photographs, and GPS coordinates.
- AI-assisted image analysis and incident classification.
- Structured emergency information for command-centre review.

### 2. Multilingual Voice Emergency Reporting
- Voice reporting support for Telugu, Hindi, and English.
- Speech-to-text conversion.
- Automatic generation of structured incident reports.
- Users can review and edit the transcription before submission.

### 3. Intelligent Incident Prioritization
- Calculates an urgency score from 0–100.
- Considers the number of affected people, verified severity, time sensitivity, escalation risk, incident category, and accessibility.
- Provides priority levels to support operator decisions.

### 4. Duplicate Emergency Detection
- Compares incoming reports with existing incidents.
- Uses location, time, category, and description similarity.
- Displays possible duplicate matches and similarity information.
- Allows operators to confirm, separate, or merge reports.

### 5. AI-Based Resource Optimization
- Uses Google OR-Tools for resource allocation recommendations.
- Considers urgency, resource availability, capacity, compatibility, and travel distance.
- Supports multiple incidents occurring simultaneously.
- Recalculates recommendations when new incidents or resource updates occur.

### 6. Real-Time Emergency Map
- Displays emergency incidents and available resources.
- Uses GPS coordinates and interactive map visualization.
- Helps operators understand the geographical distribution of emergencies.

### 7. Community Responder Network
- Supports volunteer registration and availability management.
- Allows eligible volunteers to view and respond to suitable requests.
- Supports first aid, evacuation assistance, food and water distribution, and disaster relief coordination.
- Includes volunteer verification and task status tracking.

### 8. Offline Emergency Reporting
- Allows reports to be saved locally when internet connectivity is unavailable.
- Queues reports for synchronization.
- Automatically attempts synchronization when connectivity returns.
- Uses unique report identifiers to reduce duplicate submissions.

### 9. Emergency Performance Intelligence
- Displays emergency operation KPIs.
- Tracks incident categories, priorities, response times, and resource utilization.
- Provides charts and analytical reports.
- Supports date-based filtering and data export.

## 🧠 AI Agent Architecture

RAKSHA AI 2.0 follows a modular, multi-agent-inspired architecture. Each agent or service handles a specific emergency management responsibility.

| Agent | Responsibility |
|---|---|
| Emergency Orchestrator Agent | Coordinates the emergency workflow |
| Incident Detection Agent | Analyses and classifies incoming reports |
| Urgency Assessment Agent | Calculates incident priority |
| Resource Optimization Agent | Recommends resource allocation using OR-Tools |
| Duplicate Detection Agent | Identifies potentially repeated reports |
| Voice Processing Agent | Converts multilingual voice reports into text |
| Location & Routing Agent | Handles geolocation and travel information |
| Community Responder Agent | Coordinates eligible volunteers |
| Offline Sync Agent | Manages offline report synchronization |
| Performance Analytics Agent | Generates operational insights |
| Explainability Agent | Explains AI recommendations |

**Architecture note:** These agents can be implemented as a combination of Python services, ML models, optimization algorithms, and workflow modules. They do not all need to be independent LLMs.

## 🚑 Real-Time Example: Multiple Accidents

Consider a situation where four accidents occur simultaneously.

| Incident | Affected People | Example Priority |
|---|---:|---|
| Accident A | 5 | Critical |
| Accident B | 4 | Critical |
| Accident C | 3 | High |
| Accident D | 2 | Medium |

**Available ambulances: 3**

The system analyses all four incidents and considers urgency, medical severity, ambulance capacity, availability, compatibility, and estimated travel time.

The optimization engine recommends suitable ambulance assignments for the highest-priority incidents while identifying incidents that still require resources.

If a fourth ambulance becomes available, the system can recalculate the allocation recommendations.

*The priority labels above are illustrative. Actual priorities depend on verified incident information and the configured scoring model. The number of affected people alone does not determine dispatch priority.*

**Important:** AI provides decision support. Final emergency dispatch decisions remain under authorized human operator control.

## 🏗️ System Architecture

```text
                 CITIZEN / VOLUNTEER
                         |
                         v
              REACT FRONTEND APPLICATION
                         |
          +--------------+--------------+
          |              |              |
          v              v              v
      Emergency       Voice &        Community
      Reporting       Image AI       Responders
          |              |              |
          +--------------+--------------+
                         |
                         v
                  FASTAPI BACKEND
                         |
          +--------------+--------------+
          |              |              |
          v              v              v
      Incident       Urgency        Duplicate
      Detection      Assessment     Detection
          |              |              |
          +--------------+--------------+
                         |
                         v
               RESOURCE OPTIMIZATION
                    GOOGLE OR-TOOLS
                         |
                         v
              COMMAND CENTRE DASHBOARD
                         |
          +--------------+--------------+
          |              |              |
          v              v              v
      Live Map       Assignments     Analytics
                         |
                         v
                  FIREBASE SERVICES
```

## 🛠️ Technology Stack

### Frontend
- React.js
- Vite
- JavaScript
- Tailwind CSS
- Lucide React
- Recharts
- Leaflet / OpenStreetMap

### Backend
- Python
- FastAPI
- Uvicorn

### AI & Machine Learning
- Scikit-learn
- TensorFlow / Keras
- OpenCV
- Natural Language Processing
- Speech-to-Text Processing

### Optimization
- Google OR-Tools

### Database & Authentication
- Firebase Firestore
- Firebase Authentication
- Firebase Storage
- Firebase Realtime Database

### Development Tools
- Visual Studio Code
- Git and GitHub
- Antigravity
- Postman

## 📂 Project Structure

```text
RAKSHA-AI-2.0/
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── dashboard/
│   │   ├── maps/
│   │   ├── services/
│   │   └── App.jsx
│   ├── package.json
│   └── vite.config.js
│
├── backend/
│   ├── agents/
│   ├── models/
│   ├── services/
│   ├── optimization/
│   ├── routes/
│   ├── utils/
│   ├── main.py
│   └── requirements.txt
│
├── datasets/
│   ├── raw/
│   └── processed/
│
├── docs/
│   ├── architecture.md
│   └── project_documentation.md
│
├── .env.example
├── .gitignore
└── README.md
```

*The structure is a suggested organization; adapt folder and file names to match the actual repository.*

## ⚙️ Installation & Setup

### Prerequisites

Install the following:

- Python 3.10 or above
- Node.js and npm
- Git
- Firebase project and configuration
- Visual Studio Code (recommended)

### 1. Clone the Repository

```bash
git clone https://github.com/YOUR_USERNAME/RAKSHA-AI-2.0.git
cd RAKSHA-AI-2.0
```

### 2. Setup Backend

```bash
cd backend

python -m venv venv
```

Activate the virtual environment.

**Windows:**

```powershell
venv\Scripts\activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

Start the FastAPI server:

```bash
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

Backend API:

```text
http://localhost:8000
```

API documentation:

```text
http://localhost:8000/docs
```

### 3. Setup Frontend

Open another terminal:

```bash
cd frontend

npm install

npm run dev
```

Open the local development URL displayed by Vite, usually:

```text
http://localhost:5173
```

### 4. Firebase Configuration

1. Create a Firebase project.
2. Enable the required Firebase services.
3. Configure Authentication and Firestore.
4. Configure Storage if image uploads are used.
5. Add the Firebase configuration to your frontend environment variables.
6. Configure backend credentials securely where required.

Example `.env.example`:

```env
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=

VITE_API_BASE_URL=http://localhost:8000
```

Never commit real API keys, service-account credentials, or private secrets to GitHub.

## 🔄 Emergency Workflow

```text
Citizen submits emergency report
             |
             v
AI analyses report information
             |
             v
Incident category is suggested
             |
             v
Duplicate detection is performed
             |
             v
Urgency score is calculated
             |
             v
Available resources are evaluated
             |
             v
OR-Tools recommends allocation
             |
             v
Operator reviews recommendation
             |
             v
Authorized dispatch and response
             |
             v
Incident status is updated
             |
             v
Performance analytics are generated
```

## 🔐 Safety & Reliability

- AI-generated classifications and urgency scores are decision-support outputs, not confirmed medical diagnoses.
- Human operators retain control over actual dispatch decisions.
- Resource allocation must respect availability, capacity, and compatibility.
- Duplicate reports must be reviewed before merging.
- Volunteer assignments must be limited to verified and appropriate activities.
- Citizen and volunteer personal information and location data must be protected.
- Offline reports must clearly indicate that they have not yet reached the command centre.
- Estimated, simulated, and verified operational metrics must be clearly distinguished.

## 🚀 Future Scope

- Integration with official emergency response services.
- Advanced traffic-aware ambulance routing.
- Improved multilingual speech recognition.
- More robust image and incident classification models.
- IoT-based emergency and environmental monitoring.
- Advanced predictive emergency analytics.
- Integration with verified hospital and emergency resource networks.
- Improved disaster-response coordination.

## 🌍 Expected Impact

RAKSHA AI 2.0 aims to:

- Improve emergency incident visibility.
- Support faster and more informed prioritization.
- Reduce inefficient resource allocation.
- Improve coordination among citizens, volunteers, and responders.
- Provide explainable, data-driven recommendations.
- Support emergency command centres with operational intelligence.

## 👥 Team

**Project:** RAKSHA AI 2.0  
**Event:** IGNITE 2026  
**Domain:** Artificial Intelligence | Emergency Management | Optimization | Public Safety

**Team Members:**
- Member 1 – N.Kranthi
- Member 2 – A.Omkar
- Member 3 – V.Madhuri
- Member 4 – A.Siddhardh

## 📄 License

This project is developed for educational, research, and hackathon demonstration purposes. Add an appropriate open-source license before public redistribution.

---

### RAKSHA AI 2.0

**"Intelligence that prioritizes. Technology that coordinates. Action that saves lives."**
