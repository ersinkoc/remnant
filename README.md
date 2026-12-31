# Remnant

[Play Remnant](https://remnant.oxog.dev/) · [Physics notes](PHYSICS-AUDIT.md) · [Deployment history](https://github.com/ersinkoc/remnant/actions/workflows/pages.yml)

The last human shift ended 83 years ago. You are Unit 07, a salvage robot in a district that still runs on scavenged parts. Repair your power supply, watch the crew build new machines and follow the freight trains out to settlements that trade, invent hardware and survive storms.

![Unit 07 in the rail yard](docs/rail-yard.jpg)

Remnant is a single-player WebGL 2 simulation built with Three.js r188, Rapier and Vite. Hardware acceleration is recommended.

## Play your first shift

Walk to the front of **Wreck 12** with WASD. Press **E** for the robot's optical feed. Keep walking in this view, right-drag to look around and move the mouse to aim a hand. Get close enough to reach the hardware. Use **M** to mark another destination.

1. Click the orange power driver next to the wreck. Hold **Left Alt** to place your free hand below the screw. Hold left click on the screw and roll the wheel up until it comes out. You can also pull the mouse left. Press **Z** to pocket each caught screw. If you miss, press **H** to look down and click the loose screw. **Q** attracts nearby screws.
2. Remove all the fasteners on a plate and click the plate to grip it. **F** discards armor or puts down a module. To fit armor, click the cyan mounting bracket on your chassis. Press **Z** to take one screw from your pocket. Aim at the center of a cyan bore. Click when the display reads **Aligned**. A click near the edge starts the screw at an angle. Hold left click on that screw and scroll down or push right to tighten it. Repeat for each empty bore. The plate only locks in after every fastener is tight.
3. Remove the guard and both shoulder plates in any order. Unscrew the power cell, grip it and fit it to your own chassis for 39% lower consumption.
4. Walk through the gate to **Wreck 13**. Extract the alternator and carry it to the substation. Use **H** to look down and click a module you put down. At the substation, set down the alternator to free your other hand. Catch and store both panel screws. Click to open the cover, pick up the alternator again, then seat and secure it. Click the cover to lower it, insert both screws and tighten them. The restored station doubles charging speed.

Completed work, individual screw positions, the driver, held parts and unfinished installations survive a reload. Spend credits at station parts shops. Crate delivery remains a separate job. Press **G** for automatic delivery or **F** to pick up and put down the crate yourself.

**Q** marks the nearest memory shard for 12 seconds. Walk over it to read the record and restore up to 12 Wh. The main battery starts full, holds its charge at rest with empty hands and allows slower reserve travel at zero. Use **M** to select a site, **R** to recharge and **X** to walk outside. **V** follows a worker. Open **N** to explore the atlas once the crew has founded a settlement. Press **J** to see what happened while you were away.

## Frame damage and arc welding

Press **6** in the yard and **Tab** to cycle damaged sections. Approach the fallen section within 1.75 m. Click **GRIP** to pick it up with the opposite hand. A service clamp extends from the chest if both hands are missing. Click **FIT** at the fracture to align and clamp the part, or press **F** to release. Repair the arm before lifting cargo or servicing a wreck.

Hold **left mouse** and trace the orange seam. Each zone must reach full melt. Move on at white heat. Pink signals overheating, which reduces the strength of that weld. Release the torch and let the pool solidify. Check the joint strength readout. A weak joint can snap under a load that a sound weld can carry. Press **6** to stow the torch. Loose sections, unfinished beads and joint strength survive reloads.

The active rig tracks bending, permanent set, fatigue and crack depth per structural assembly. Foot reactions, payload, rope tension and collision impulses load effective rectangular sections. Stress reversals accumulate fatigue. Once a crack starts, growth above threshold uses a game-calibrated power law inspired by the [AFGROW fatigue crack growth handbook](https://www.afgrow.net/applications/dtdhandbook/pdfs/sec5_1_0.pdf#page=8). A fracture splits the render mesh and reduces speed. For the player's main arms, forearms and hands in the yard, the distal assembly leaves the fall solver and becomes a dynamic Rapier body with compound collision shapes. It keeps its internal joints fixed while loose. Other assemblies retain their joint pivots. A nine-zone enthalpy model approximates conduction, melting, cooling and burn-through with accelerated game parameters. It omits volumetric finite elements and liquid-metal flow. The offline economy preserves the yard crew's saved wear without simulating individual impacts.

Run `node metal-test.mjs` for cyclic loading and mesh separation. Run `node metal-view-test.mjs` to crash, reload a partial weld and repair the full rig with mouse input.

## Damaged fasteners

Watch the optical feed while tightening. Release the mouse at **Seated**. If the driver reports **Cross-threaded**, hold Left Alt and reverse with the wheel immediately. Catch the screw and try again from the center. Forcing it damages the threads. Additional tightening after seating can strip the thread. Holding Shift while continuing to tighten applies high torque and can snap the head.

Use the number row with the driver equipped. Hold left click on the damaged fastener while turning the wheel.

| Key | Attachment | Action |
| --- | --- | --- |
| 1 | Driver | Normal fastening and reversing |
| 2 | Pilot drill | Scroll down on a broken shank until drilling is complete |
| 3 | Reverse extractor | Scroll up to pull out a stripped screw or a drilled shank |
| 4 | Thread tap | Scroll down on the damaged empty bore to restore its threads |
| 5 | Replacement | Exchange one extracted fastener for a fresh screw in the free gripper and switch back to the driver |

A stripped screw can be extracted directly. A snapped one requires a pilot hole. A damaged bore rejects screws until you finish tapping it. Repair progress survives reloads.

## Run locally

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Open [the local game](http://localhost:5173/). Development starts a companion Node process for persistent simulation. For the browser-only build run `npm run build` and `npx vite preview`, then visit [the preview](http://localhost:4173/).

## Field rope

Press **Y** with your hands free in the hangar, yard or a city street. A ring marks the nearest accessible attachment. Move closer or use **Tab** to cycle nearby trees, structures, robots, drums and loads.

| Control | Action |
| --- | --- |
| E | Fasten one end, then the other. With both attached, take the second end back. |
| Z / X | Reel in / pay out |
| F | Lock length for towing or let the line spool freely |
| R / Y | Untie / stow |
| G with the rope equipped and untied | Inspect the loose line at your feet and manipulate it with both hands |

Try pulling the T-06 crate in the service bay. Select it with Tab, press E, hold Z briefly and walk away. To winch a sled to a tree, fasten the sled, walk to a trunk, fasten the second end, then reel in. A safety release protects against excessive stretch. City couriers and home crews also use rope-drawn sleds for deliveries. Load forces affect motion in the active scene. Offscreen deliveries use the economic simulation.

## Hosting and saves

The [Pages workflow](.github/workflows/pages.yml) installs locked dependencies, tests the simulation, builds `dist` and publishes it on pushes to `main`. GitHub Pages uses GitHub Actions as its source. The [CNAME](public/CNAME) is `remnant.oxog.dev`.

The hosted game saves in the current browser on this domain. On return it simulates elapsed time and produces a shift report. Keep site storage enabled. Clearing site data removes that world. The development server keeps its own disk-based world.

## Free roam

| Input | Action |
| --- | --- |
| WASD / Shift | Move relative to the camera / run |
| Hold ← / → while stationary | Step left or right through continuous turns in the yard or on city streets |
| V / Escape | Observe the next fleet unit / return to Unit 07 |
| C | External, over shoulder, optical feed |
| Drag / wheel | Look around / external zoom |
| Click in shoulder view / L | Lock pointer |
| Escape | Release pointer or interrupt travel |
| E / H | Toggle optical feed / look down |
| Mouse / Wheel / Hold left Alt | Aim a hand, adjust reach or steer the other hand |
| Right drag | Look around in optical feed |
| Left click / Tab | Grip or seat hardware / swap driver hands when free |
| Hold left click + wheel up or down | Loosen or tighten the screw under the driver |
| Left Alt while loosening | Catch a screw with the free hand if within reach |
| Z in optical feed | Store a held screw or retrieve one |
| F | Drop the held screw, set down a part or handle cargo |
| G | Deliver the crate to the opposite marked pad |
| R | Dock or end charging after engagement |
| X | Navigate to the yard or back inside |
| M | Select a site, inspect modules and read records |
| J | Review the last absence and filter events by unit |
| T | Freight lines and shipment tracking |
| N | World atlas and settlement travel |
| B / Left / Right | Open the district survey and move between projects |
| Q | Locate a memory shard and push nearby drums |
| ? button | Controls |

Movement cancels automatic navigation. Mechanical audio starts on the first input. Use the speaker button to mute. If pointer capture is unavailable, drag to aim.

Each of seven wrecks has a front guard, two shoulder covers and a core. Unit 12 upgrades your power supply. Other modules are required at six installations. Open the housing, bring the matching module and commission the equipment. The counter tracks 28 removal steps and 18 service steps. Eight additional memory shards are scattered around the district.

## Autonomous fleet

Units 21–25 navigate the district independently. They reserve loose arm assemblies, pick them up, carry them on their backs, answer faults and exchange damaged forearms. Discarded assemblies enter the salvage pool again. Four induction pads serve the crew. The seven player wrecks and the Unit 07 charger remain available for your objectives.

Press V to cycle fleet cameras or select a unit in the live list. Escape or movement returns control. Opening the field log does not stop world time. Closing the page parks Unit 07 while the workers continue their shift.

## Persistent district

The local Node service listens on 127.0.0.1:5187. Snapshots alternate between world.json and previous.json under %LOCALAPPDATA%/Remnant/district-04 on Windows, or ~/Remnant/district-04 elsewhere. Each snapshot contains a full world. Copy both files to back up the district. The most recent valid snapshot is restored when the service starts. A new tab takes over writing from the previous one.

The game checkpoints every four seconds, on task completion and when leaving. A forced browser shutdown can lose the last few seconds. The server takes over after the last heartbeat expires. It runs the same fleet navigation, energy, wear and repair logic in a headless simulation. Unit 07, cargo and loose prop physics are parked. When the computer or service is stopped, elapsed time is simulated on the next launch. Long absences may take time to catch up. Use `npm run world` to launch the development service separately if needed.

The shift report stores totals for the whole absence and the latest 120 fleet events. Press J to reopen it. The game keeps the last report across quick reloads. Run npm run test:world for the isolated browser-close and service-restart test.

Run npm run test:crew to simulate fifteen minutes without input, check separation, charging and repair cycles and exercise the observation controls.

## Autonomous construction

The fleet starts with five workers. Workers collect fabrication kits from eight stacks, deliver them to construction sites and weld each stage. The north freight gantry extends the entrance. The assembly hall adds a playable room beyond the south shutter. The solar bank, water condenser, radio spire, salvage depot and wind station change the skyline. Power generation, cooling and recovery equipment improve fleet performance.

The assembly jig builds units 26, 27 and 28 from three kits and a recovered forearm each. New units enter the same maintenance, rescue, charging and building schedules. The 41 home stages are the starting district. After commissioning, units 21–28 remain its maintenance team. An extra recovered kit launches a survey rover at the northern pass. Additional workers are built and stationed in new regions. There is no global population, region or building count limit.

## Intercity trade

Neighboring settlements open a freight contract when one can meet another's shortfall and a carrier and construction energy are available. Ore and silicon are reserved at contract time. A shipment replenishes the destination only on arrival. Imports can restart production after local deposits run out. Cities with a solar surplus also exchange power cells for reconditioned service kits through recurring contracts. The service batches, maintenance consumption and credit entries are calculated from the route timetable.

Road work takes 14 simulated seconds or 22 seconds with a water crossing. Recurring demand of at least 12 units per round trip funds a rail upgrade after the initial road freight. Each stop allows five seconds for handling. A road leg takes 38 seconds including stops, a rail leg 22.

Press T or click a colored connection on the atlas to visit a route. Teal indicates roads, blue indicates bridges and amber indicates rail. Use the filters, line number or arrow keys to select a route. F tracks the load, O returns to overview and V rides on board. C enters the pedestrian path. Walk with WASD to a terminal or click its city name to enter the destination. Escape returns to the atlas. Replay buttons revisit construction and past shipments without changing live inventory. L returns to live time. J includes deliveries during your absence.

Run npm run test:freight for inventory, accounting, migration, replay, camera and route crossing checks. Run node freight-test.mjs --shots for screenshots from an isolated profile.

## World atlas

Press N to open the atlas. Select a region with the mouse, arrow keys or region number. M expands the map. Frontier tracks new outposts. The amber square leads home. Use C to walk or switch to an overview, F to cycle local robots and Escape to return. Walk along a central road through a marked gate to cross into an adjacent region.

Each region has its own ore, silicon and sunlight yields. Extraction, factories, energy supply and local demand determine the order and rate of production. Once an outpost can afford a survey mission it supplies the next journey. A depleted region transitions to maintenance. Older claims gain survey priority. Distant production uses discrete events. Individual city workers have permanent identities and work counts. Street motion is reconstructed for the visited region, separate from the home physics simulation.

The save keeps a versioned expedition seed and elapsed frontier time. The server and browser reconstruct the same decisions and resources without serializing every mesh or citizen. The actual scale depends on available CPU and memory. Run npm run test:frontier to check a simulated week, material accounting, road connectivity, replay and in-browser controls.

Click any new project in the shift report to visit it. Use Before to compare built structures against the previous shift or Original to see the undeveloped site. Selecting a completed robot follows its live camera. Escape closes the survey. Use npm run test:colony to simulate an hour away using an isolated temporary save. Run node colony-test.mjs --shots to capture survey views.

## Physics and testing

Rapier simulates dropped panels, drums and released cargo at 60 Hz. A navigation capsule checks routes and collisions. Walking bipeds use a separate joint dynamics solver with gravity, motor limits, planted contacts and corrective steps. High-speed impacts in the yard and strong wind can overwhelm the stabilizer. The robot then falls from its current stance and uses its hands and legs to stand again. Run `node balance-test.mjs` and `node balance-view-test.mjs` to check disturbance recovery and player controls. During carrying, the crate follows the same transform as the grip targets. Finger contact and small scenery are approximated. Software rendering disables shadows, reflections and post-processing and can be very slow.

Run npx playwright install chromium and npm test for headless simulation, grip, navigation, field log, camera and audio signal checks. For screenshots, run node check.mjs shot work charge outside shoulder optics while the development server is on port 5173. Run node smoke.mjs for a live render and input check.

## Assets

Robot, machinery and structures are generated in code. The following HDR environment and PBR textures are from [Poly Haven](https://polyhaven.com/license) under CC0.

- [Industrial Sunset 02](https://polyhaven.com/a/industrial_sunset_02)
- [Damaged Concrete Floor 02](https://polyhaven.com/a/damaged_concrete_floor_02)
- [Cracked Concrete Wall](https://polyhaven.com/a/cracked_concrete_wall)
- [Concrete Moss](https://polyhaven.com/a/concrete_moss)
- [Rusty Metal 02](https://polyhaven.com/a/rusty_metal_02)
- [Rusty Painted Metal](https://polyhaven.com/a/rusty_painted_metal)
- [Rusty Corrugated Iron](https://polyhaven.com/a/rusty_corrugated_iron)

## City stations and freight transfers

District 04 connects to the first city's station. Press **P** to reach it. Each station lists only its own working rail connections. Choose a destination under **Station departures** to see a route with the fewest train rides. The planner marks the next train with **NEXT**. The map and freight monitor can suggest a destination without moving Unit 07.

**R** walks to the recommended platform. Click a departure or use the matching number key for a different connection. **E** queues boarding or cancels the queue. A train needs three seconds of boarding time and follows its own clock. At a station, press **J** for **Freight jobs**. Search by city and accept a request to collect its parcel. **F** also takes the selected destination's current request when available. Jobs reflect local cell and service kit reserves, the workforce and building count. Each unit costs the origin one energy for its specialty or two for the other product. **F** returns the parcel and refunds this energy before the first boarding.

Carry the same parcel across transfers with **R** and **E**. **P** takes the station lift for a walk in town. Use **F** at the final station to hand over the parcel. The buyer receives one supply unit for a 44-second service cycle, pays the seller, and pays Unit 07 the agreed fee based on urgency and the shortest route at acceptance. Detours do not change the fee. **C** changes cameras. Trains run while away, and a completed ride resumes at its destination with the parcel intact.

At a platform with empty hands, **K** opens the parts workshop. **Buy & fit** pays the city from your courier wallet and installs a permanent upgrade on Unit 07. Local manufacturers discount their specialty. Each arm upgrade adds one unit of freight capacity. The depot packs as much as demand and local energy permit for a single destination. Larger loads pay more. Battery capacity starts at 100 Wh and increases with each generation. Drive upgrades improve walking speed with diminishing gains. A new pack comes charged. **U** connects or disconnects platform charging, including while holding cargo. At zero charge the robot can still reach a platform in reserve mode.

Cities gain regional freight links through their survey parents and mature neighbors. Existing commercial lines retain their timetable. Planned rails become available after construction. Run npm run test:travel and npm run test:freight to check travel and settlement.

## Autonomous worker progression

Open **N → Robot roster** to inspect workers in a city. Select an entry to follow its local deliveries or open its commercial route. **V** follows the home crew and **T** shows the operator of a freight service. The shift report lists home deliveries, pay and part spending.

Home workers carry depot orders between assignments. City couriers earn credits at the unloading stop of their distribution circuit. Commercial operators earn credits on completed loaded legs, including their local experience before assignment. Empty trips do not pay. Automated contracts run alongside the player's freight board.

Open **N → Research** to inspect a city's assembly works. Each factory researches lifting, energy storage and mobility in parallel. Local ore, sunlight and silicon influence the time needed in each field. A discovered design must finish assembly before anyone can buy it. After each release, research proceeds to the next generation with no final tier. The shift report records discoveries and production releases while away.

Workers compare payload demand, power draw and travel distance against their current equipment and local prices after each delivery. A courier can save for an expensive part, prioritize a different part after a change of work or wait for production. The roster shows the most recent purchase and the reason for the next one. After three installed upgrades the physical frame reflects the work performed before each refit. Each robot compares walking, rolling and tracked running gear against its work history. The assembly works builds a fitted load frame with a matching wheelbase, deck height, power racks, sensor cluster and grippers. Four- and six-arm builds support freight above or below the main grips. Wheels trade traction for range and tracks favor heavy loads. The roster shows the design code and production status. B2 denotes walking legs, W counts wheels, T counts rollers per track, A counts arms and the last number records the half-gauge in millimeters. Run npm run test:frames to check movement, turns and cargo contact. Cargo is consolidated into sealed carriers. The atlas reports trade plus local workshop receipts less wages.

Home dispatches and completed job counts persist in the save. City and line records are reconstructed from birth dates, assignments and completed legs, including offline time. Run npm run test:careers for payroll and replay checks.

### Evolving parts

Open **N → Evolution** to inspect the shared design archive. Click an E-number to inspect a trial, follow its parents or compare offspring. The dashed amber contour shows the first parent. The robot roster shows fitted parts and active trials.

Experienced city workers rank three generated profiles against their own delivery history. They can start from scratch, mutate a released drawing or splice sections from two designs. Workshops machine the selected profile for six seconds. After the worker finishes a delivery, the simulation compares stock, parent designs and recent competitors on the same recorded workload. The mass, bending and cooling indices use a simplified mechanical model. Parts affect carrying capacity and energy use. Existing freight contracts keep their agreed quantity and timetable.

The network is reconstructed from the world's seed and timeline, including for earlier saves. Run `npm run test:evolution` to check lineage, mesh validity, adoption and replay.

### Field trials

Open **N → Field trials** in a chartered city. The workshop assigns a worker to operate a scout on an outlying survey route. Watch it approach the obstacle, fabricate a rig and fetch a sample. The camera shortcuts find scouts using discovered techniques. Sample returns allow the local lab to compare an extra prototype. The shift report counts newly opened routes and reused designs.

The solver searches continuous combinations of displacement, jet thrust, rotor lift, traction and battery capacity. It checks the loaded return trip for support, clearance, resistance and energy. These are simplified estimates. The visible scout uses a force controller to track the planned crossing and return to the charging dock. Released equipment is shared with workers and Unit 07.

### Unit 07 and the shared workshop

In **N → Unit 07 · Mobility**, select a published lift design and a flotation design. **Install & walk** fits both for free. Designs marked F-E come from workers sizing a field design for a completed job and checking the loaded configuration. The station workshop offers the latest published modules with **K**. The design numbers and the auxiliary charge persist.

**WASD** moves in city view. Hold **Space** to rise, release to hover and hold **Ctrl** to descend. The starting crossroads has a canal ahead once the first swim design is published. With pontoons installed, walk into the canal to swim. In riverside cities, follow the east road at z = 9 to open water. The same modules work while carrying cargo through a station's city. Yard flight is limited to the outdoor area beyond the hangar. The auxiliary pack recharges on land.

Daily couriers use floats on canals, rotors over cargo barriers and grapples for loading. Bridge haulers can use powered lift. The yard crew uses grapples and traction upgrades to reduce power consumption. Timetables and freight commitments are preserved.

### Force controls

Space requests climb, Ctrl requests descent and releasing both requests hover. Airspeed and altitude take time to settle. Select a motor with adequate thrust for total weight. Pontoons need enough displacement for the loaded rig. Winds and currents can move the robot even with no input. The status line shows total mass, ground speed, electrical draw and local flow in SI units. See [physics checks](PHYSICS-AUDIT.md) for controlled measurements and limits.

### Wind and currents

Open **N** and press **B** in Overview to inspect street wind. Press **B** again to inspect the river or canal and a third time to hide the overlay. Move with WASD to sample other locations. Arrows trace local flow and orange marks stronger rotation. Watch the wake behind the old foundations on the east river. Moving robots react to local drag, updrafts, cross-currents and rotational flow. See [physics checks](PHYSICS-AUDIT.md) for measurements and limits.

### Weather and recovery

Open **N → Weather**. Choose **Storm**, **Flood** or **Repair** to cycle between affected settlements. Blue map markers indicate floods, red indicates damage and amber indicates a watch or storm. **Inspect worksite** centers the camera on a damaged facility. The panel lists the response unit, recent repairs and local defenses. The return report includes regional impacts and links to recent worksites.

The world clock advances fronts across every surveyed settlement, independent of the camera. The local service continues after the tab closes. After a service shutdown the same events are replayed for elapsed time on reopening. Older saves start weather at migration, preserving their earlier history. Each front has a location-dependent arrival time. Terrain, river depth, rainfall, fatigue and protection determine flooding and wind damage. Local grids can lose energy, selected machines halt and crews slow down. Emergency reserves fund preparation, repairs and new designs. After repairs, workers compare alternative section counts and sizes for braces or gates and can inherit successful designs from other settlements.

This is an event-based regional model. High-resolution flow grids and rain rendering run in active scenes. Visible wind inflow is limited to 13 m/s for numerical stability while damage uses the full regional gust. Run `npm run test:weather` for replay, offline recovery and UI checks.

### Robot rescue

Open **N** and choose **SOS** or press **R** to follow a live emergency. Press **R** again to cycle through calls. The button appears while a team is responding. Choose **Join rescue**, walk toward the casualty with **WASD** and hold **E** when prompted. Stay on the ground within 2.8 m. Secure the tow line, wait for the winch, move closer to replace the damaged module and finally restart power. Release **E** between steps. Every completed intervention shortens the team's remaining work. Leaving the scene lets the crew finish independently.

At a settlement with a workshop, a strong front can disable one local worker when two other workers can respond. The facility technician and assigned freight carriers are excluded. The casualty, winch operator and field technician suspend local deliveries. Drive motors, shoulder actuators, power regulators and optical sensors can fail. The roster records breakdowns and successful responses. The return report covers incidents during your absence.

### When Unit 07 goes down

Open **N**, visit a city in a flood or storm and press **C** to walk. High water or wind can overcome your stability. Fitted arms, drive and battery change your mass. Hold **Q** to plant your feet when the warning appears. On foot, sustained exposure can disable a module. Two free local workers take your call when a clear recovery lane is available. The response takes about 42 to 45 seconds. Drag to look around as the crew winches you in, replaces the module and restores control. The journal reports recoveries during your absence.

Unit 07 has protection while working within five metres of a selected SOS, while using flight or swim equipment and for the remainder of the same front in a city after recovery. Personal emergencies start in city Walk mode. The service replays recorded incidents and crew assignments when loading a world.

Both local workers and Unit 07 use a 3D Rapier world during a fall and tow. A standard biped has 38 rigid bodies including 24 finger segments. Hinges, ball joints, mechanical stops, ground friction and an off-centre surge determine its pose. The solver steps at 180 Hz during the first 1.6 seconds of impact and 90 Hz afterwards, skipping settled intervals. Wheeled and multi-arm frames use their own bearings and grippers. Getting up runs at 270 Hz. Arm drives push against the ground, knee and ankle motors bring the feet underneath the torso and a powered angular stabilizer corrects tilt. Hand and foot loads come from Rapier contact impulses. A stable stance needs at least 0.24 seconds of continuous support, low speed and a centre of mass close to the base.

A winch can approach from a cross street. Look for **Line contact** on the SOS panel. The cable slides around collidable building corners, gate posts and other static street obstacles. Each free span uses gravity and particle distance constraints. Elastic tension at the harness follows the last span, including friction at bends. The solver uses simplified collision shapes.

A crossing worker or Unit 07 can deflect a cable with a moving leg, arm or chassis. A loaded snag on a moving biped can take its leg out from under it. City traffic holds the fallen worker's place while it gets back up. Watch **Line caught**, **Caught in tow line** and the hand and foot loads in the rescue panel. Contact with passers-by runs in the current city view.

A line starts straight between attachment points. Wind adds slack and buffets the cable. Moving machines, self-contact, friction and tension can trap a crossing. The winch backs off while the field technician lifts the upper strand and pulls it sideways. A trapped line may need several attempts. While walking near a live tow, hold **V** to grab a reachable section, move or scroll to guide it and let go to release. The winch and harness ends stay attached.

### Rope work

Equip the rope with **Y**, then press **G** on the ground in the yard, hangar or a city. Unit 07 kneels and works the 1.44 m free section directly on the ground. Press **Y** to pick it up for towing. Work continues in the surrounding city. An emergency interrupts rope handling.

- Drag with the left or right mouse button to grip a strand with that hand. Ending the drag parks the grip. Drag again to move it. Scroll to raise or lower the selected hand. **Tab** changes the selected hand.
- Click again to release the corresponding grip. **Z** and **X** release left and right. **Space** releases both and stops the helper and air jets.
- To tie an overhand knot, form a loop, take an end over the standing line, lift the crossing with the other hand and pass the end beneath it through the opening. Pull the ends apart. To undo it, feed slack toward the crossing and reverse the threading.
- **B** toggles the air jets. Leave both hands open to see the cord move under airflow alone. A knot is possible but not guaranteed.
- **H** starts or cancels automatic untying. It inspects actual crossings, lifts one strand, feeds the nearer tail through and checks its work. Stop it and take over if a loop remains. **G** or **Esc** closes the rig. The cord shape is saved.

The solver runs the loose line at 150 Hz with a finite diameter and friction. The hand view reads alternating over/under crossings, while the rescue panel reports interleaved loaded contacts. Both are geometric estimates. Neither classifies every knot. Run `npm run test:cord` for hands, air-only motion, robot assistance and browser controls. Use `npm run test:snag` for city traffic and emergency lines and `npm run test:ragdoll` for physical joints and obstacle contacts.

Run `npm run test:player-rescue` for force, replay, offline and player controls checks, `npm run test:rescue` for NPC rescue and intervention checks and `npm run test:weather` for regional weather.
