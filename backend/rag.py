"""
ChromaDB RAG — Company Policy Store
Seeds 10 detailed policies on startup and provides retrieval.
"""
import chromadb

client = chromadb.PersistentClient(path="./chroma_db")
collection = client.get_or_create_collection(name="company_policies")

POLICIES = [
    {
        "id": "pol_01",
        "document": "Cost Approval Matrix v2.0",
        "section":  "3.2 Approval Thresholds",
        "content":  "Estimates under £20,000 are auto-approved by the system. Estimates between £20,000 and £50,000 require Area Manager sign-off. Estimates exceeding £50,000 must be approved by the Finance Manager before any civil works begin."
    },
    {
        "id": "pol_02",
        "document": "Conservation Area Guidelines",
        "section":  "2.1 Heritage & Planning",
        "content":  "All FTTP civil works within any designated conservation area require a heritage impact assessment. Written approval from the Local Planning Authority must be obtained before commencement. This typically extends the project timeline by 10–15 working days."
    },
    {
        "id": "pol_03",
        "document": "Environmental Standards Policy",
        "section":  "1.4 Environmental Impact Assessment",
        "content":  "Any route exceeding 1 km in total distance requires a formal Environmental Impact Assessment (EIA) submitted to and cleared by the environmental safety team. Works must not begin until EIA clearance is granted."
    },
    {
        "id": "pol_04",
        "document": "Rural Subsidy Programme",
        "section":  "4.1 Eligibility & Application",
        "content":  "Sites in designated rural deployment zones are eligible for a 40% government infrastructure subsidy. Eligibility criteria include: minimum 2 km from an urban exchange, no existing cable broadband service. Applications must be submitted to DCMS via the rural deployment portal."
    },
    {
        "id": "pol_05",
        "document": "Street Works Permit Policy",
        "section":  "5.1 Permit Requirements",
        "content":  "All excavation works on public footpaths or highways require a Street Works Permit (S50/S171). Standard permits take 5 working days. Expedited permits (urgent/emergency tier) take 2–1 days at a 50% surcharge. Traffic management plans must accompany any road crossing permit."
    },
    {
        "id": "pol_06",
        "document": "Technical Standards for FTTP v3",
        "section":  "6.2 Fiber Specifications",
        "content":  "All fiber optic cable must be single-mode OS2. Ducts must conform to BS EN 61386. ONT units must be sourced from the approved vendor list. OTDR testing must be completed at every splice enclosure and readings logged into the OSS."
    },
    {
        "id": "pol_07",
        "document": "RBAC & Data Access Policy",
        "section":  "2.4 Role Permissions",
        "content":  "Network Planners may view and submit their own requests only. Senior Planners may override estimates with written justification. Area Managers may approve estimates £20k–£50k within their assigned region. Finance Managers approve all estimates above £50k and may access any region. System Admins have full access including audit trails and policy modification rights."
    },
    {
        "id": "pol_08",
        "document": "Road Crossing Safety Policy",
        "section":  "7.1 Traffic Management",
        "content":  "All road crossings require Traffic Management Plans (TMP) and a designated Traffic Marshal. Major road crossings (A-roads, dual carriageways) require Highways Agency pre-approval. Work hours restricted to 9am–4pm to minimise disruption. Emergency works may be permitted outside these hours with police liaison."
    },
    {
        "id": "pol_09",
        "document": "Contingency & Risk Framework",
        "section":  "8.3 Risk-Based Contingency",
        "content":  "Baseline contingency is 10% of total direct costs. Projects rated high complexity add 3%. Projects with detected utility conflicts add 2%. Urgent or emergency priority projects add 2%. Maximum contingency cap is 15%. Risk register must be completed for all projects with contingency above 12%."
    },
    {
        "id": "pol_10",
        "document": "Audit & Compliance Charter",
        "section":  "9.1 Record Retention",
        "content":  "All cost estimation records, agent audit trails, and approval decisions must be retained for a minimum of 7 years (2555 days) in compliance with GDPR and telecoms regulatory requirements. Audit logs must include a SHA-256 tamper-proof hash. All records must be reproducible given the same input parameters."
    },
]


def seed_policies():
    if collection.count() == 0:
        collection.add(
            ids=[p["id"] for p in POLICIES],
            documents=[p["content"] for p in POLICIES],
            metadatas=[{"document": p["document"], "section": p["section"]} for p in POLICIES],
        )
        print(f"✅ ChromaDB seeded with {len(POLICIES)} policies.")
    else:
        print(f"ℹ️  ChromaDB already has {collection.count()} policies.")


def retrieve_relevant_policies(query: str, top_k: int = 4) -> list:
    results = collection.query(query_texts=[query], n_results=min(top_k, collection.count()))
    docs = []
    for i in range(len(results["documents"][0])):
        docs.append({
            "content":  results["documents"][0][i],
            "document": results["metadatas"][0][i]["document"],
            "section":  results["metadatas"][0][i]["section"],
            "distance": round(results["distances"][0][i], 4) if results.get("distances") else 0,
        })
    return docs
