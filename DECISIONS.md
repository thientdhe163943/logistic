# Implementation decisions

- Route learning uses contiguous recorded sequence per confirmation and vehicle. Co-route pairs ignore shipment-line duplication. Directed adjacency is counted separately. Any observed contrary direction suppresses a sequence recommendation in development. Bounds are 150 lines per route, 100,000 pattern keys and 100 displayed patterns; truncated results suppress route suggestions.

- Development learning counts distinct active confirmations for an owner/store/driver and requires a unique leader with at least two observations in the latest 100 confirmations. Reviews are immutable audit events scoped to the exact evidence set. Reviewed recommendations do not alter assignments or masters.

- Use the approved FastAPI, SQLAlchemy, Alembic and PostgreSQL stack with a React/TypeScript/Vite frontend and Ant Design. TanStack Query manages remote state and React Router manages navigation. Install additional feature libraries when their modules use them.
- Use an opaque HttpOnly cookie backed by hashed server-side session tokens. Scope API operations to verified memberships. Development admin/viewer controls are provisional while C14 is open.
- Keep development ingestion and draft assignment server-gated. An assignment is a draft reference to a catalog vehicle. Operational route versioning, vehicle constraints and confirmation require separate implementation.
- Use the logistics design profile with standard density and compact tables. Tokyo day selection is shared across modules.
- Keep JavaScript prototype behavior as regression evidence. The Python address key is exercised through ingestion and does not merge stops.
- Call the original solver through a bounded Node subprocess with JSON input while retaining FastAPI as the application backend. Keep shipment rows separate pending physical-stop policy and store route results separately from manually pinned assignments.
- Record development receipts against existing warehouse, location and product masters. The daily view labels its totals as receipt-only until outgoing movements are supported.
- For the development dispatch map, project depot and destination master coordinates into a local SVG and draw the saved solver sequence. This avoids a map-provider dependency and leaves room for KML, district fallbacks, and road-network routing.
# Phase 4.2A decisions

Use the prototype solver result as the basis for both strategies in each shadow evaluation. Admit reviewed directed sequences only while their exact evidence is eligible. Apply unique adjacent swaps between automatic stops when both routes pass the prototype evaluator and total estimated route distance stays at or below baseline. The development endpoint returns the comparison in memory and exposes no apply action.

## Phase 4.2C development policy

The ordered combined objectives are removing spot routes, reducing region crossings, then shortening the return leg. Learning can refine the resulting order if those objectives are preserved. A completed spot consolidation must preserve every shipment and fit within the original estimated total distance. Home-bound and regional candidates revalidate delivery windows, capacity, tonnage, and return cutoff and preserve routes with manual or fixed stops.

## Scheduling and booking development policy

Use one same-day schedule per driver. Vehicle time overlaps are conflicts, and booking overlaps at one destination are warnings. Planned manual work is elapsed shift time less non-overlapping breaks. External booking changes, employment rules and statutory working time require approved inputs.

## Warehouse development decisions

Keep the existing warehouse ID on each location and use an optional parent ID for hierarchy. Lower levels may be omitted where the physical layout is unknown. Use deduplicated outbound shipment-line frequency as the ABC metric. Equal frequencies share the class at entry to their tie group. Separate products with zero activity. Preview storage only for empty targets with an explicit class, available flag, product, owner, lot, temperature zone and unit capacity.

