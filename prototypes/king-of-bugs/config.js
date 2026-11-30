// PROTOTYPE - NOT FOR PRODUCTION
// Question: Do 10 to 40 students stay hooked through build, raid and results in 20 minutes?
// Date: 2026-11-30
// Every tuning value lives here, each with value, min, max and step. The game reads them live
// through tune.<name> (index.html, phone.html); the tweak panel, an add-on, writes them back here.
window.CONFIG = {
  seed: 1, // every gameplay random call reads rng(), seeded from this (or ?seed= in the address)
  volume: { value: 0.5, min: 0, max: 1, step: 0.05 },
  // -- session
  build_time: { value: 360, min: 20, max: 600, step: 10 },     // seconds of the build phase (PRD: 6 min)
  raid_time: { value: 45, min: 10, max: 120, step: 5 },        // seconds per raid attempt
  raid_gap: { value: 3, min: 1, max: 8, step: 1 },             // seconds of intro and of result card
  raids_per_level: { value: 2, min: 1, max: 4, step: 1 },      // teams that try each level
  budget: { value: 12, min: 4, max: 24, step: 1 },             // trap points per team
  teams_small: { value: 4, min: 2, max: 5, step: 1 },          // teams when fewer than teams_big_at players
  teams_big_at: { value: 24, min: 8, max: 40, step: 1 },       // players from which there are 5 teams
  bot_seats: { value: 8, min: 4, max: 20, step: 1 },           // bots fill up to this many players
  // -- scoring
  clear_bonus: { value: 100, min: 0, max: 300, step: 10 },     // points to a raider that clears
  time_bonus: { value: 2, min: 0, max: 5, step: 0.5 },         // points per second left on a clear
  builder_bonus: { value: 50, min: 0, max: 200, step: 10 },    // to the builder per failed raid
  fair_bonus: { value: 50, min: 0, max: 200, step: 10 },       // to the builder if any team clears
  // -- the bug
  walk_speed: { value: 3, min: 1.5, max: 5, step: 0.25 },      // tiles per second
  jump_height: { value: 2.2, min: 1.2, max: 3.5, step: 0.1 },  // tiles
  jump_apex: { value: 0.35, min: 0.2, max: 0.6, step: 0.025 }, // seconds to the top of a jump
  spawn_inv: { value: 0.8, min: 0, max: 2, step: 0.1 },        // seconds safe after a respawn
  // -- traps
  turret_period: { value: 2, min: 0.8, max: 4, step: 0.1 },    // seconds between bullets
  bullet_speed: { value: 4.5, min: 2, max: 9, step: 0.5 },     // tiles per second
  fire_period: { value: 2.4, min: 1, max: 5, step: 0.2 },      // seconds for a firewall cycle
  fire_on: { value: 1.2, min: 0.4, max: 3, step: 0.1 },        // seconds a firewall burns per cycle
  fire_height: { value: 2, min: 1, max: 3, step: 0.25 },       // tiles tall
  freeze_time: { value: 1, min: 0.3, max: 2.5, step: 0.1 },    // seconds a Breakpoint freezes the bug
  gc_range: { value: 3, min: 1, max: 6, step: 1 },             // tiles a Garbage Collector sweeps
  gc_period: { value: 3.2, min: 1.5, max: 6, step: 0.2 },      // seconds for a full sweep there and back
  // -- bots
  bot_horizon: { value: 1.6, min: 0.8, max: 3, step: 0.1 },    // seconds a bot looks ahead
  bot_noise: { value: 0.07, min: 0, max: 0.3, step: 0.01 },    // seconds of jump-time wobble of a raiding bot
  bot_build_min: { value: 6, min: 1, max: 60, step: 1 },       // seconds before a bot team locks a level
  bot_build_max: { value: 16, min: 2, max: 120, step: 1 },
};
