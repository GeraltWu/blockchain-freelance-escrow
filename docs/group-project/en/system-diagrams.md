# System Diagrams

[中文版](../zh/system-diagrams.md) · Figures reflect the current mobile milestone escrow implementation.

## Required diagram set

| Assignment category | Figure | Editable source | Use |
|---|---|---|---|
| System architecture | [Architecture](../diagrams/architecture.svg) | [SVG](../diagrams/architecture.svg) | Components, financial authority and data boundaries |
| Smart contract interaction | [Sequence](../diagrams/contract-interaction.png) | [PlantUML](../diagrams/contract-interaction.puml) · [SVG](../diagrams/contract-interaction.svg) | Cross-contract creation and dispute callbacks; separate withdrawal |
| Data model | [Model](../diagrams/data-model.png) | [PlantUML](../diagrams/data-model.puml) · [SVG](../diagrams/data-model.svg) | On-chain entities and active SQLite records |
| Process flow | [Flow](../diagrams/process-flow.png) | [PlantUML](../diagrams/process-flow.puml) · [SVG](../diagrams/process-flow.svg) | Funding, review, dispute, refund and settlement paths |
| User interface | [Mobile wireframes](../diagrams/mobile-ui.svg) | [SVG](../diagrams/mobile-ui.svg) | Overview, project detail and dispute information hierarchy |

Additional explanations: [milestone state machine](../diagrams/milestone-state.png) ([PlantUML](../diagrams/milestone-state.puml)); [original-text save sequence](../diagrams/text-save.png) ([PlantUML](../diagrams/text-save.puml)). Each also has an SVG export in `diagrams/`.

## Interpretation

Architecture arrows distinguish API requests, server RPC reads and wallet-signed transactions. The API is not the custody or financial-settlement authority. Registry/Core/Manager are three contracts in one Sepolia deployment, not three cloud services.

Data-model relationships are logical associations; the SQLite schema does not create foreign keys into blockchain storage. Records are scoped by chain and Core address, while text also binds to a verified transaction event. Existing legacy migration tables are omitted because they are not the current financial read model.

The process diagram follows one milestone. Other milestones can settle independently. It abstracts user waiting and retries; only role/state/time-valid transactions can take a branch. Approval applies only to SUBMITTED work. Timeout settlement requires a caller and is not automatic.

Wireframes use sample values to illustrate the overview, project details and dispute information hierarchy. UI labels remain English in both language versions, matching the application.

## Diagram sources and export

Set the PlantUML JAR path and run these commands from the repository root to regenerate the five UML figures.

```powershell
$plantUmlJar = 'C:/path/to/existing/plantuml.jar'
java -jar $plantUmlJar -charset UTF-8 -tsvg 'docs/group-project/diagrams/*.puml'
java -jar $plantUmlJar -charset UTF-8 -tpng 'docs/group-project/diagrams/*.puml'
```

The two styled SVG illustrations are standalone vector sources; edit their text/shapes directly in a text/vector editor. Use SVG for scalable slide or report export, PNG for compatible UML previews. Do not stretch diagrams or label wireframes as actual screenshots.
