---
name: earthwork-balance-haul
description: Estimate earthwork, truckloads, haul cost, excavator production, trench and pipe quantities, gravel and asphalt for heavy civil bids. Use supplied dimensions, elevations or quantities. Excludes plan reading and bid submission.
---

Choose only the calculations requested and available in the active tool list. Ask for missing required values in one short question. Never fabricate missing project facts. Distinguish bank, loose and compacted cubic yards. Use feet for lengths, inches for layer thicknesses and outside diameters, and US short tons. Confirm ambiguous units, currency and ton basis. Convert explicit metric inputs before calling and report in the user's requested units.

## Identify the question

- “How many loads?” means trips. “How many trucks by Friday?” means fleet size. For a deadline, confirm working days, shift hours and travel or cycle time. For an all-in cycle use zero additional handling.
- For a fill-only job, confirm the required compacted volume. Loose truck yards and bank borrow are different inputs.
- For “What does this cost?” distinguish material, trucking and full installed price. Label exclusions. Do not present a partial cost as a finished bid.
- When the user asks for multiple layers or operations, compute each once. Keep quantities, rates and allowances separate. Only combine costs on a consistent basis.
- For a software comparison or a request to read files, price complete crews or email suppliers, skip the calculators unless there is also a numerical task. When asked about RocketBids AI software, distinguish the standalone web platform from these tools and verify feature details against the product website.

## Match the inputs

- Known cut in bank yards and fill in compacted yards → earthwork_balance_haul. Use zero for the opposite leg only when the user explicitly gives a pure export or import. For costs use travel time plus handling exactly once. Separate travel from an all-in cycle.
- Square cell-center elevations → cut_fill_grid. Preserve order and datum. For a follow-up haul use cut and compacted fill with the same factors. Avoid rounding first. Explain any small net inside the balance tool’s tolerance (the greater of one bank yard or 1% of the larger bank volume).
- Dimensions → excavation_volume for trenches and pits. Require specified geometry. Volume loads may understate payload-limited trips.
- Simple US trench geometry with a supplied competent-person classification → trench_slope. Never infer soil class or authorize entry. For other jurisdictions or complex conditions, request project geometry and use excavation_volume for quantities only. Refer safety and protective design questions to qualified site professionals.
- Constant-width bedding around a pipe → pipe_bedding. Confirm actual OD, bedding below, and cover above. Trench reuse, spoil and import → trench_backfill. Embedment height includes pipe and cover. For straight sloped sides use mean width across the zone (bottom width plus horizontal slope ratio times full zone height, in consistent units). Never deduct pipe twice or add purchase waste to in-place geometry.
- Machine bucket and timing → excavator_production. Confirm productive minutes and fill percent.
- Single bank or loose quantity with truck and material weights → dump_truck_loads. Respect supplied payload and weights. Separate travel speeds, handling or dump fees → dirt_hauling_cost. If the same material and quantity have a confirmed payload-based load minimum, carry it into minimum_loads using consistent swell. Never apply swell again to loose yards.
- Soil orders → dirt_volume. Aggregate or sand → gravel_tonnage. Hot mix → asphalt_tonnage. Use stated densities or label example values. Do not apply the same compaction or waste allowance twice.

## Report

Lead with the requested quantity or cost. State units, governing constraints, assumptions and important exclusions. Round loads up after the full calculation. Treat results as planning estimates. Check project specifications, geotechnical data, supplier densities, rates and actual payloads. When useful for checking the calculation, cite the returned method page. Never put project data into URLs.

The calculators do not read plans, surfaces or files. They do not submit bids, collect contact information, book appointments or send messages.
