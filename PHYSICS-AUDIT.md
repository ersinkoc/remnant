# Movement and scene audit

## Turning on foot

Run `node turn-test.mjs` for left and right turns beyond one revolution, braking, heading wrap and walking reversals at 12, 30, 60 and 120 Hz. The test samples heel and toe positions in world space, checks sole clearance, verifies that each raised foot carries zero load and measures bone lengths. The browser test holds both arrow keys in succession and checks the final heading and position.

The controller schedules double support, transfers load and holds each supporting sole fixed. A linear inverted pendulum estimates lateral balance from the planned pressure trajectory. The player's stationary turn integrates angular speed with an 85 N·m drive limit, assumed friction coefficient of 0.72 and payload inertia. These are model parameters. The step planner supplies pressure targets. Each sole integrates a bounded swing force and yaw torque. A loaded sole stays fixed on a level surface.

## Joint dynamics and loss of balance

The walking solver integrates lumped joint masses under gravity, projects the coupled link constraints and advances damped motors at substeps of at most 1/120 s. Each knee and elbow has its own velocity. Ankle support, limb mass distribution, payload, acceleration and wind enter the torso balance equations. The controller tries a corrective step toward the projected fall. Insufficient support or excessive tilt transfers the current pose and momentum to the Rapier fall and righting solver.

Run `node balance-test.mjs` to compare 30 and 205 N·s lateral impulses and measure hand support during recovery. Run `node balance-view-test.mjs` to sprint into an obstruction in the yard, check that navigation pauses and verify that the robot can turn again after standing.

Horizontal navigation still uses a collision capsule or a traffic route. Walking uses a reduced model with planned load fractions, a flat support plane and fixed grips. Its joint masses do not have individual scenery colliders. Rapier supplies individual rigid bodies, collision impulses and articulated self-righting during a fall. The original geometric solver still handles flight, swimming and wheeled or tracked poses.

## Hands and fasteners

The optical feed uses the player camera and existing arm chains. Mouse aim supplies a wrist target, with reach limited by the links. A driver can engage one fastener at a time. Wheel or horizontal mouse input drives a torque-limited motor. The shaft and bore use the same truncated 60° thread profile for geometry and contact queries, with a 4.5 mm pitch over 36 mm. Rotation and axial travel are integrated separately at up to 1/4800 s per step. The solver samples both flanks at 12 angular positions per turn, transforms the samples by the insertion tilt and measures penetration into the mating helix. The resulting compliant contact forces, friction and bearing compression resist the driver. This is a reduced contact model. It does not solve continuum deformation or crack propagation.

Off-center insertion creates an angular error up to 0.2 rad. Opposing flank loads can jam the screw. Reverse drive relieves a jam. Continued torque accumulates thread damage, and a torsional stress threshold at the neck can detach the head. Material strengths and driver characteristics are gameplay settings. Pilot drilling, extraction and tapping use player-controlled tool travel. Rapier simulates the separated pieces. Run `node fastener-view-test.mjs` to jam a screw, strip a bore, use the tap, shear a replacement head and extract its shank.

A screw clears the last thread with its remaining spin and axial speed. A reachable free gripper can catch it. Otherwise Rapier simulates the head and offset shaft as a compound rigid body with gravity, floor impacts and friction. The gripper magnet helps collect loose fasteners. The jaw guides the tip to within 4 mm and 0.09 rad of the selected insertion pose before starting a quarter turn. The selected pose can itself be crooked. Run `node fasteners-test.mjs` for friction, breakaway, time step agreement and conservation of fasteners across reloads.

A held salvage part has a dynamic Rapier body with a fixed joint to a kinematic jaw proxy. Its collision mask excludes the player's navigation capsule. The proxy follows the wrist. The fingers close visually and do not simulate independent fingertip friction. The tool uses a reach check and an extending bit. A compatible bracket aligns the part before tightening. The panel and final bracket travel use constrained positions.

Run `node play-test.mjs` to exercise the driver, partial loosening, armor fitting, dropped module recovery, walking and a full machine repair. `node world-test.mjs` checks persistence including an unfinished mounting screw.

## City traffic

Run `npm run test:traffic` to reproduce the proximity comparison. Seed 3666579449, starting age 1,700 seconds, first eight settlements, 80 seconds per settlement at 30 samples per second. The baseline uses the former direct timetable positions. The revised path reserves room for the robot ahead before moving, brakes into each corner and turns during the stop. Each pair is counted once per sample when horizontal center separation is under 1.25 m.

| Measurement | Timetable positions | Queued movement |
| --- | ---: | ---: |
| Pair samples below 1.25 m | 3,798 | 0 |
| Minimum separation after correction | | 2.387 m |

These are proximity samples, not individual crashes. The comparison excludes a moving player. The queue controls local motion while a district is visible. The offline economy still settles jobs by timetable. A blocked courier's animation can therefore lag its ledger.

## Robot and environment checks

- The city and train street controllers test the swept rotor footprint and the vertical extent of obstacles. The clearance test uses mesh vertices and a precise Three.js bounding box, then checks a blocked takeoff, a clear takeoff, a roof descent and an overhead beam.
- Wrist shoes follow hand transforms. The joint solver preserves hinge direction across frames and handles a collinear pole. Run `npm run test:frames` to verify eight chassis configurations, contact distances, segment lengths and ground contact.
- Cargo changes hands at a stationary lift before the turn. Road markings and raised curbs stop before intersections. City cranes travel on a clear strip across the roof. Rotor sweep, gate lintels and masts have separate clearance checks.
- Run `node mobility-test.mjs --shots` for the swim, lift, hover and landing sequence. Run `node atlas-test.mjs citizen` for the street follow view.

## Scope

Collision checks use simplified envelopes. These tests do not certify every articulated mesh, every procedural city, or every possible simultaneous player action. Visible flight and flotation now use a force integrator with kinematic collision envelopes. The hangar retains its own navigation and Rapier colliders.

## Flight and water dynamics

Run `npm run test:dynamics`. The time step is subdivided to at most 1/120 s. In the controlled test the same rotor, rated at 1,250 N, starts at rest on a flat pad in still air. The two-second climb command is identical across loads.

| Total mass | Height gained | Electrical energy |
| --- | ---: | ---: |
| 80 kg | 5.95 m | 15.11 Wh |
| 116 kg | 1.31 m | 19.65 Wh |
| 135 kg | 0 m | 19.82 Wh |

The 80 kg swimmer with a 280 N jet travels 10.54 m in still water over six seconds. Against a 1.6 m/s current it travels 5.11 m. The 135 L floats settle about 5.8 cm deeper at 116 kg than at 80 kg. At 155 kg the test rig sinks to the bed. The suite also checks unpowered drift, free fall, reduced motor power, a crosswind and 30/60/120 Hz agreement.

Unit 07 has a nominal dry mass of 64 kg before hardware. A freight unit adds 4 kg and the yard crate weighs 16 kg. These are game calibration values. Weather varies by site, position and simulation time. The equations use [relative-flow drag](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/drag-equation/) and [displaced water volume](https://openstax.org/books/university-physics-volume-1/pages/14-4-archimedes-principle-and-buoyancy). Motor efficiency, projected areas and torque gains are estimates. Rotor thrust and tilt use the local flow grid. The model approximates each rotor group as a momentum source. Autonomous motion tracks scheduled waypoints while the scene is active. Offline production, contract timing and scout certification use the existing aggregate estimates.

## References

[Rapier character controllers](https://rapier.rs/docs/user_guides/javascript/character_controller/) explains why a kinematic body needs obstacle tests. [Three.js Box3](https://threejs.org/docs/pages/Box3.html) documents precise world bounds. [Simple two-joint inverse kinematics](https://theorangeduck.com/page/simple-two-joint) covers reach limits and joint rotation axes.

## Rotor wash and surface wakes

Run `npm run test:wash` for the controlled checks and the browser exercise. Each active district gathers simultaneous sources. A rotor has a downward core and an outward pressure footprint that spreads with height. Low obstacles occlude the radial component. Each robot ignores its own direct jet. Local water height affects buoyancy, and a passing jet transfers momentum to nearby swimmers. Ground couriers slow down and brace while maintaining route separation.

The test compares Rapier bodies in a gravity-free world, with masses of 0.1 and 10 kg at opposite sides of the same low rotor. After one 1/60 s impulse the horizontal speeds were 0.185 and 0.039 m/s. Other checks cover distance, altitude, wall occlusion, response of a second robot, a directional water jet, wave propagation and settling. The wave solver uses a damped height grid with a stability-limited timestep. Surface disturbances are capped at 13 cm for gameplay stability. The separate 3D velocity field supplies local drift and rotation. Breaking waves and individual blade wakes remain unresolved.

Effects are local to the active scene. Decorative chips, dust, droplets and wave grids are transient. Existing saved rigid bodies retain their normal save behavior.

## Local 3D air and water

Press **N** and use **B** in Overview to cycle between wind, water and the regular view. The arrows follow the horizontal part of the computed velocity at street height or just below the water surface. Their pulsing highlights show flow direction. Amber marks stronger rotation about the vertical axis. The readout samples the camera focus. Use WASD to move that focus.

The active district and outdoor yard use staggered 3D velocity grids. The solver transports momentum by backtracing, applies diffusion and horizontal vorticity confinement, and iteratively projects face velocities to reduce divergence. Building envelopes and submerged foundations close cell faces. Wind enters from the upwind sides. River flow enters upstream, passes round the submerged obstacles and leaves downstream. Rotor and jet forcing feed back into the velocity fields. Robots sample flow at their own positions for drag, drift and turning. The single-valued surface wave model remains separate.

Run `npm run test:fluid`. The controlled test uses 40 × 5 × 76 cells, 120 steps of 0.05 s each and a 2 m/s inlet. Two 8 m tall buildings flank a 3 m gap. A separate 2 m deep river contains a foundation of radius 1.55 m. The numbers below are simulation measurements in these fixtures.

| Probe | Result |
| --- | ---: |
| Along-street velocity in the gap at 1 m | 2.594 m/s |
| Downstream velocity behind the foundation | −0.306 m/s |
| Vertical vorticity on opposite sides | +3.40 and −2.62 /s |
| Unpowered swimmer velocity after 0.1 s, flank and wake | +0.251 and −0.021 m/s |
| Mean absolute velocity divergence, air and water | 0.0042 and 0.0084 /s |

The interactive grids update at 10 Hz for air and 20 Hz for water, separately from the finer robot integrator. Grid spacing varies with area. The solids are rasterized from coarse collision geometry. The solver uses bounded velocities and finite projection iterations. It is intended for interactive gameplay and is not validated for engineering predictions. Only active regions maintain transient fields. The solver falls back to ambient conditions outside the grid. Offline travel uses scheduled routes.
