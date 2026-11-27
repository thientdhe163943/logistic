# Logistics requirements analysis

Lac Service’s Chiaki warehouse needs one Japanese-language system for shipment intake, dispatch, warehouse operations and JPY billing. Operational dates use Asia/Tokyo. Food and Pharma have distinct workflows. Food has four owner-specific intake formats. Pharma dispatches directly and its storage and rate policies require separate approval.

## Source inventory

| Source in this workspace | Role |
| --- | --- |
| [Principles](../system_design_principles_logistics_auto_dispatch_v0.2.md) | Constraints and scope boundaries |
| [HLD](../architecture_design_logistics_auto_dispatch_v0.2.md) | Module and integration boundaries |
| [LLD](../lld_logistics_solver_billing_inventory_v0.2.md) | Rules, schema alternatives, C01–C17, acceptance cases |
| [Vietnamese requirements](../Yeu_cau_he_thong_va_dac_ta_he_thong_VI.md), [Japanese requirements](../要件定義書兼システム仕様書.md) | Customer scope, current behavior and extensions |
| [Vietnamese logic design](../Dac_ta_phat_trien_thiet_ke_logic_VI.docx), [Japanese logic design](../【開発仕様書・論理設計書】物流管理・自動配車システム本番開発用.docx) | Typed schema, detailed algorithms and acceptance |
| [Vietnamese minutes](../Bien_ban_hop_chi_tiet_VI.docx), [Japanese minutes](../【議事録】物流管理・自動配車システム構築_協議議事録（AI学習・要件詳細）.docx) | Operational priorities and follow-up evidence |
| [Prototype bundle](../在庫配車SYS_ソースコード一式.txt) | Observable implementation baseline |

Workspace filenames omit the numbered copy suffixes in the brief. Each logic-design Word package has 14 tables and each minutes package has two. The four packages contain no Word drawings, embedded image media, or embedded files. The repository’s existing examples, tokens and scripts form a Japanese UI design reference kit. A production logistics application stack was not present at discovery.

See the [feature inventory](feature_inventory.md), [traceability matrix](requirements_traceability_matrix.md), [rules](business_rules_catalog.md), [prototype analysis](prototype_analysis.md), [conflicts](document_conflicts.md), [open questions](open_questions.md), [screens](screen_inventory.md), [workflows](user_workflows.md) and [implementation plan](implementation_plan.md).
