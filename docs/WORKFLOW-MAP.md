# HEAVEN Website Upgrade Workflow

```mermaid
flowchart TD
    A(["Your Website Request"]) --> B["BUILD Orchestrator"]
    B --> C["Architect: Inspect and Plan"]
    C --> D{"Research Needed?"}
    D -->|Yes| E["Researcher: Technical Research"]
    D -->|No| F["Define Acceptance Criteria"]
    E --> F
    F --> G{"UI Changes?"}
    G -->|Yes| H["Designer: UI/UX and Accessibility"]
    G -->|No| I["Developer: Implementation"]
    H --> I
    I --> J["Tester: Build, Tests and QA"]
    J --> K{"All Checks Passed?"}
    K -->|No| L["Developer: Fix Issues"]
    L --> J
    K -->|Yes| M["Reviewer: Independent Review"]
    M --> N{"Critical Findings?"}
    N -->|Yes| L
    N -->|No| O["Final Report and Release Preparation"]
    O --> P(["Your Approval"])
    P --> Q(["Manual Deployment by You"])
```

## Agent responsibilities

- **build:** Coordinates the complete workflow.
- **architect:** Analyzes architecture and plans changes.
- **researcher:** Researches technical solutions.
- **designer:** Handles design, UX and accessibility.
- **developer:** Implements frontend and backend changes.
- **tester:** Runs tests and quality checks.
- **reviewer:** Independently reviews changes and security.

## Safety

- Preserve unrelated changes.
- Never access secrets.
- Never deploy or publish automatically.
- Resolve critical review findings before release.
- Owner approval is required before deployment.
