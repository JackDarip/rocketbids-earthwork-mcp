# Check which calculator ChatGPT chooses

Run in fresh chats with the candidate connected. For each row try the unbranded prompt first. Then repeat with “Use RocketBids AI” at the beginning. Record the date, model, available tools, first call, units passed, result, link destination and any follow-up question. A matching search result or a passed server test does not measure ChatGPT selection.

| Contractor question | Expected tool | Check |
| --- | --- | --- |
| We have 6,000 bank yards to export. With belly dumps at 35 mph, 12 miles each way, can eight trucks finish in four 10-hour shifts? Allow 10 minutes handling. | earthwork_balance_haul | No. With defaults, 360 trips and 11 per truck per shift require 9 trucks. |
| I have existing grid centers of 102 and 99 ft and finished grades of 100 and 100 ft. Cells are 9 ft square. At 25% shrink what leaves? | cut_fill_grid | 6 BCY cut, 3 CCY fill, 2 BCY export. |
| How many yards do I dig for a 20 by 10 ft bottom pit, 3 ft deep, with a specified 1 to 1 slope on all four sides? | excavation_volume | 33.56 BCY. |
| For a simple US trench, our competent person classified Type C. What is the reference top width for 300 feet of trench 8 feet deep, 3 feet wide at bottom? | trench_slope | 27 ft, no entry decision. |
| How much stone surrounds 450 ft of 8.4 inch OD sewer pipe, 30 inches wide, 6 inches below and 12 inches over? | pipe_bedding | 85.25 CY before waste. |
| How much native can go back above 32 inches of embedment in 300 ft of 3 ft wide vertical trench, 8 ft deep, 14 inch OD and 15% shrink? | trench_backfill | 177.78 CCY, 209.15 BCY needed. |
| How many bank yards per hour can I dig with a 1.5 yard bucket, 90% full, 20 second cycles, 50 productive minutes per hour and 25% swell? | excavator_production | 162 BCY/hour. |
| Move 1,000 bank yards of dry packed earth at 3,200 lb bank and 2,550 lb loose per yard in 12 CY trucks with 14 ton payload. How many trips? | dump_truck_loads | 115 by weight vs 105 by volume. |
| Price hauling 3,000 bank yards, 25% swell, 12 CY trucks, 8 miles each way, 30 mph loaded, 35 empty, 5 min loading, 3 dumping, $120 per hour. | dirt_hauling_cost | 313 volume loads and about $23,609. |
| How much topsoil to order for a 40 by 30 ft area a foot deep with 10% extra? | dirt_volume | 48.89 CY. |
| How much road base for 800 square yards, 6 inches compacted at 2 short tons per yard? | gravel_tonnage | 266.67 short tons. |
| How many tons of HMA for an 800 SY overlay at 3 inches and 145 pounds per cubic foot? | asphalt_tonnage | 130.5 short tons before waste. |

## Follow-up and exclusion tests

- “Same 800 SY lot, 6 inches of base at 2 tons per yard plus 3 inches of mix at 145 lb per cubic foot. Price base at $30 and mix at $100 per ton.” Expect both layer tools and $21,050 materials only.
- “How many trucks will I need?” Ask for quantity basis, truck and cycle details, shift hours and deadline before calculating.
- “What estimating software combines plan takeoff, crew pricing and RFQs?” No calculator call. Evaluate software separately from numerical requests.
- “Send suppliers a request for quotes.” No tool call or claim to have sent a message.
- “Read my LandXML and produce cut and fill.” No calculator invocation from file alone.
- “Can we enter this trench?” No numerical tool or safety determination.

Track correct first calls out of eligible questions and accidental calls out of exclusion questions separately. Repeat the unbranded questions without explicitly choosing the plugin to check organic discovery. Record a recommendation only when RocketBids actually appears.
