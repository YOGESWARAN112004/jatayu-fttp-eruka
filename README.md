# FTTP Cost Estimation Orchestrator

A production-grade, multi-agent system designed to automate the end-to-end estimation of **Fibre to the Premises (FTTP)** build costs for enterprise telecommunications providers.

## 🏗️ System Architecture

```mermaid
graph TD
    subgraph Frontend
        A[React + Vite App] --> B[Leaflet Map]
        A --> C[Agentic Chat Interface]
        A --> D[Approval Dashboard]
    end

    subgraph Backend [FastAPI Orchestrator]
        E[Auth Agent] --> F[Geocoding Agent]
        F --> G[Distance Agent]
        G --> H[Cost Engine Agent]
        H --> I[Scheduling Agent]
        I --> J[Policy RAG Agent]
        J --> K[Confidence Agent]
        K --> L[Audit Agent]
    end

    subgraph Persistence
        M[(SQLite / SQLAlchemy)]
        N[(ChromaDB RAG)]
    end

    subgraph External_APIs
        O[Groq / Llama 3 LLM]
        P[Nominatim Geocoder]
    end

    C <--> E
    E <--> M
    J <--> N
    F <--> P
    H <--> O
    L --> M
```

## 🚀 Key Features

### 1. Multi-Agent Orchestration
The system utilizes an 8-step autonomous pipeline to transform natural language site requests into detailed engineering estimates:
- **Natural Language Parsing**: Groq-powered LLM parsing of site locations and urgency.
- **Geocoding Agent**: Resolves free-text locations (e.g., "OMR Sathyabama Chennai") into precise coordinates via Nominatim.
- **Road-Aware Routing**: Simulates realistic road paths (using a 1.35x road-bend factor) instead of simple straight-line distances.
- **Cost Engine**: Calculates a granular 10-point breakdown (Civil, Materials, Labor, PM, Regional Adjustments).
- **Holiday-Aware Scheduling**: Predicts completion dates accounting for regional holidays and surface-specific excavation rates (e.g., 15m/day for roads).

### 2. RAG & Policy Enforcement
Every estimation is cross-referenced against a dynamic knowledge base stored in **ChromaDB**:
- **Retrieval-Augmented Generation (RAG)**: The system fetches relevant clauses from technical docs (e.g., "TelNet Standards v3") based on the site's profile.
- **Cost Approval Matrix**: Automatically flags high-value quotes for multi-level manager review based on £20,000 and £50,000 tiers.
- **Guardrails**: Implementation of cost-per-meter and total-variance sanity checks. If an estimate falls outside standard engineering bands (e.g., <£30/m), the system triggers a "Review Required" flag.

### 3. Role-Based Access Control (RBAC)
A strict security model ensures integrity across the lifecycle of an estimate:
- **Front Desk / Planner**: Can initiate requests and view their own dashboard.
- **Senior Planner**: Can submit estimates and apply cost overrides with justification.
- **Area Manager**: Authority to approve/reject estimates between £20k and £50k.
- **Finance Manager**: Strategic oversight with unlimited approval authority on high-value projects.
- **System Admin**: Full control over user roles, regions, and system-wide audits.

### 4. Audit, Approval & Compliance
Designed for high-regulation environments (UK/India telecom sectors):
- **Tamper-Proof Audit Trail**: Every agent action and manual override is logged with a **SHA-256 hash**, ensuring immutability.
- **Approval Workflow**: Integrated UI for managers to review site maps, cost breakdowns, and technical warnings before digital sign-off.
- **Compliance PDF Generation**: One-click generation of professional Quotations and Regulatory Compliance Reports summarizing the audit history.

### 5. Visual Geospatial Context
- **Interactive Leaflet Maps**: Visualizes multiple route options (Duct Grid, Footpath Alternate, Road Crossing) with color-coded "zigzag" polylines to simulate street-level navigation.
- **Live Marker Telemetry**: Hover-based data points showing potential utility conflicts and surface types along the proposed path.


## 🛠️ Technology Stack

| Component | Technology |
| :--- | :--- |
| **Backend** | FastAPI (Python 3.11+) |
| **Database** | SQLAlchemy + SQLite (Core), ChromaDB (Vector) |
| **AI / NLP** | Groq (Llama 3.3 70B), RAG-enhanced context |
| **Frontend** | React, Vite, TailwindCSS Aesthetics |
| **Mapping** | Leaflet.js, OpenStreetMap (Nominatim) |
| **Reporting** | ReportLab (PDF Generation) |

## 📦 Getting Started

### Backend Setup
1. `cd backend`
2. `pip install -r requirements.txt`
3. Create a `.env` file with your `GROQ_API_KEY`.
4. Run server: `uvicorn main:app --reload --port 8000`

### Frontend Setup
1. `cd frontend`
2. `npm install`
3. Run dev server: `npm run dev`

---
**Disclaimer**: This is a production-simulated orchestrator designed for UK/India region FTTP infrastructure planning.
