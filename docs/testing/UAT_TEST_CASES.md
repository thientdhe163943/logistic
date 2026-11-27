# UAT test cases

Customer acceptance is pending for all cases. Development and QA records use synthetic data.

| Case | Requirement and source | Preconditions and test data | User actions | Expected result | Observed result and evidence |
| --- | --- | --- | --- | --- | --- |
| UAT-ALLOC-01 | WHS-01/02, LLD §9.4, TC-001 | Development Food, supported owner, location with picking sequence, one receipt of 10.125 cases and two assigned lines of 8 cases | Open Chi tiết chất hàng on the delivery date | Preview allocates 8 and 2.125, reports shortage 5.875 and leaves the receipt unchanged | Covered by synthetic API test `test_manual_inbound_is_scoped_deduplicated_and_reported_by_day`. Real-data UAT pending |
| UAT-ALLOC-02 | WHS-02, LLD §9.4, TC-001 | Designated lot of 3 cases and an earlier-expiring alternative lot of 5 cases | Preview an assigned shipment of 10 cases with the designated lot | Picks the designated lot first, identifies the replacement lot, reports a two-case shortage | Covered by a pure allocation regression. Real-data UAT pending |
| UAT-ALLOC-03 | WHS-01/02, Principles P15 | Current draft revision 2, old revision 1 and a separate Pharma membership | Request a preview with each revision and switch tenant | Stale revision returns 409 and Pharma receives no picking data | Covered by synthetic API test. Real-data UAT pending |
| UAT-ACT-01 | ACT-01, C09 | Approved warning policy and representative receipts, assignments and shipment quantities | Confirm, retry, then undo and confirm again | Actuals and stock are transactionally consistent, with no double deduction | Pending lifecycle implementation and approval |
