/**
 * Word Groups (WordCraft Pillar — Kid-Friendly NYT Connections)
 * 64 hand-crafted, ambiguity-audited word-grouping boards (16 per tier!):
 * - Tier 1 (Sprout, Ages 5–6): Picture-assisted 2×3 (6 tiles) & 3×3 (9 tiles) boards with tap-to-hear audio!
 * - Tier 2 (Explorer, Ages 7–8): 3×3 (9 tiles) & 3×4 (12 tiles) semantic & word-pattern boards.
 * - Tier 3 (Challenger, Ages 9–10): 3×4 (12 tiles) & 4×4 (16 tiles) wordplay, roots & knowledge boards.
 * - Tier 4 (Trailblazer, Ages 11+): Full 4×4 (16 tiles) clever lateral-thinking & red-herring boards!
 */

import { shuffle } from './utils.js';
import { speakText } from '../audio.js';
import { getRecentPuzzleSigs, recordRecentPuzzleSigs } from '../storage.js';

export const meta = {
  id: 'word-groups',
  title: 'Word Groups',
  pillar: 'wordcraft',
  pillarLabel: 'WordCraft',
  shortDesc: 'Sort word tiles into hidden matching groups!',
  scienceNote: 'Active semantic grouping and polysemy wordplay deepen vocabulary networks and flexible thinking.',
  timed: false,
};

const mkBoard = (id, groupSize, groups, tip) => ({
  id,
  groupSize,
  groups: groups.map((g, band) => ({ title: g[0], words: g[1], band })),
  tip,
});

// =========================================================================
// TIER 1 (Sprout, Ages 5–6): 16 picture-assisted boards (8 × 2-group, 8 × 3-group)
// =========================================================================
export const TIER1_BOARDS = [
  // 8 friendly 2-group boards (6 tiles total)
  mkBoard('wg1-01', 3, [
    ['Fruits', ['🍎 Apple', '🍌 Banana', '🍇 Grapes']],
    ['Pets', ['🐶 Dog', '🐱 Cat', '🐟 Fish']],
  ], 'One group is yummy foods you eat; the other group is animals that live at home!'),
  mkBoard('wg1-02', 3, [
    ['Things That Fly', ['🐦 Bird', '🐝 Bee', '✈️ Plane']],
    ['Things With Wheels', ['🚗 Car', '🚌 Bus', '🚲 Bike']],
  ], 'Look for things up in the sky vs. things that roll on the road!'),
  mkBoard('wg1-03', 3, [
    ['Things You Wear', ['🎩 Hat', '👟 Shoe', '🧥 Coat']],
    ['Weather', ['☀️ Sun', '🌧️ Rain', '❄️ Snow']],
  ], 'Put clothes in one group and sky weather in the other!'),
  mkBoard('wg1-04', 3, [
    ['Ocean Animals', ['🐳 Whale', '🐙 Octopus', '🦀 Crab']],
    ['Farm Animals', ['🐄 Cow', '🐷 Pig', '🐑 Sheep']],
  ], 'Which animals swim in the sea, and which live in a barn?'),
  mkBoard('wg1-05', 3, [
    ['Night Sky', ['🌙 Moon', '⭐ Star', '🦉 Owl']],
    ['Beach Day', ['🏖️ Sand', '🐚 Shell', '🌊 Wave']],
  ], 'Group the bedtime night things together and the sunny beach things together!'),
  mkBoard('wg1-06', 3, [
    ['Breakfast', ['🥞 Pancake', '🥚 Egg', '🍞 Toast']],
    ['Toys', ['🧸 Bear', '⚽ Ball', '🪁 Kite']],
  ], 'Separate the yummy morning foods from playtime toys!'),
  mkBoard('wg1-07', 3, [
    ['Bugs', ['🐞 Ladybug', '🐜 Ant', '🦋 Butterfly']],
    ['Plants', ['🌸 Flower', '🌲 Tree', '🍄 Mushroom']],
  ], 'Put the crawling/flying bugs together and the growing garden plants together!'),
  mkBoard('wg1-08', 3, [
    ['School Tools', ['✏️ Pencil', '📚 Book', '✂️ Scissors']],
    ['Kitchen Tools', ['🥄 Spoon', '🍽️ Plate', '☕ Cup']],
  ], 'Which 3 belong in a backpack, and which 3 belong on a dinner table?'),

  // 8 friendly 3-group boards (9 tiles total)
  mkBoard('wg1-09', 3, [
    ['Red Foods', ['🍓 Berry', '🍅 Tomato', '🍒 Cherry']],
    ['Wild Animals', ['🦁 Lion', '🐘 Elephant', '🦒 Giraffe']],
    ['Vehicles', ['🚂 Train', '⛵ Boat', '🚀 Rocket']],
  ], 'Look for 3 red snacks, 3 zoo animals, and 3 ways to travel!'),
  mkBoard('wg1-10', 3, [
    ['Music Makers', ['🥁 Drum', '🎸 Guitar', '🎹 Piano']],
    ['Vegetables', ['🥕 Carrot', '🌽 Corn', '🥦 Broccoli']],
    ['Winter Gear', ['🧤 Mittens', '🧣 Scarf', '🥾 Boots']],
  ], 'Group the instruments, crunchy veggies, and snowy clothes!'),
  mkBoard('wg1-11', 3, [
    ['Forest Friends', ['🦊 Fox', '🐻 Bear', '🦌 Deer']],
    ['Sweet Treats', ['🍪 Cookie', '🧁 Cupcake', '🍦 Ice Cream']],
    ['In the Sky', ['☁️ Cloud', '🌈 Rainbow', '⚡ Lightning']],
  ], 'Sort woods animals, desserts, and things up in the clouds!'),
  mkBoard('wg1-12', 3, [
    ['Sports', ['🏀 Hoops', '⚽ Soccer', '🎾 Tennis']],
    ['Drinks', ['🥛 Milk', '🧃 Juice', '💧 Water']],
    ['Body Parts', ['👂 Ear', '👃 Nose', '🖐️ Hand']],
  ], 'Match the 3 games, 3 drinks, and 3 parts of your body!'),
  mkBoard('wg1-13', 3, [
    ['Reptiles & Frogs', ['🐸 Frog', '🐢 Turtle', '🐊 Gator']],
    ['Furniture', ['🪑 Chair', '🛏️ Bed', '🛋️ Sofa']],
    ['Bakery', ['🥨 Pretzel', '🍩 Donut', '🥐 Roll']],
  ], 'Spot the pond critters, house furniture, and baked snacks!'),
  mkBoard('wg1-14', 3, [
    ['Cold Things', ['🧊 Ice', '⛄ Snowman', '🐧 Penguin']],
    ['Hot Things', ['🔥 Fire', '🌋 Volcano', '🍲 Soup']],
    ['Art Supplies', ['🖍️ Crayon', '🎨 Paint', '🖌️ Brush']],
  ], 'Separate freezing cold things, sizzling hot things, and painting tools!'),
  mkBoard('wg1-15', 3, [
    ['Birds', ['🦆 Duck', '🦜 Parrot', '🦩 Flamingo']],
    ['Shapes', ['🔴 Circle', '🟦 Square', '🔺 Triangle']],
    ['Fruits', ['🍐 Pear', '🍑 Peach', '🍉 Melon']],
  ], 'Group the feathered birds, math shapes, and juicy fruits!'),
  mkBoard('wg1-16', 3, [
    ['Bugs With Wings', ['🐝 Bee', '🦋 Butterfly', '🦟 Firefly']],
    ['Camping', ['⛺ Tent', '🔦 Light', '🧭 Compass']],
    ['Clothes', ['🧦 Socks', '👕 Shirt', '👖 Pants']],
  ], 'Look for flying bugs, camping gear, and clothes you put on!'),
];

// =========================================================================
// TIER 2 (Explorer, Ages 7–8): 16 boards (8 × 3×3, 8 × 3×4)
// =========================================================================
export const TIER2_BOARDS = [
  // 8 boards: 3 groups of 3 (9 tiles)
  mkBoard('wg2-01', 3, [
    ['Words With "SUN"', ['Sunflower', 'Sunshine', 'Sunglasses']],
    ['Ocean Creatures', ['Dolphin', 'Starfish', 'Seahorse']],
    ['Things That Spin', ['Pinwheel', 'Top', 'Carousel']],
  ], 'Spot the 3 compound words starting with SUN first!'),
  mkBoard('wg2-02', 3, [
    ['Rhyme With "CAKE"', ['Snake', 'Lake', 'Rake']],
    ['Planets', ['Mars', 'Saturn', 'Jupiter']],
    ['Kitchen Tools', ['Whisk', 'Ladle', 'Spatula']],
  ], 'Say the words aloud — 3 of them rhyme cleanly with CAKE!'),
  mkBoard('wg2-03', 3, [
    ['Things That Melt', ['Butter', 'Snowman', 'Candle']],
    ['Months of the Year', ['April', 'August', 'October']],
    ['Nocturnal Animals', ['Bat', 'Owl', 'Raccoon']],
  ], 'Which 3 turn soft in heat, which 3 are on a calendar, and which 3 stay awake at night?'),
  mkBoard('wg2-04', 3, [
    ['Words With "RAIN"', ['Rainbow', 'Raincoat', 'Raindrop']],
    ['Parts of a Book', ['Cover', 'Chapter', 'Index']],
    ['Musical Instruments', ['Flute', 'Violin', 'Trumpet']],
  ], 'Group the RAIN compound words, book sections, and band instruments!'),
  mkBoard('wg2-05', 3, [
    ['Words Ending in -FUL', ['Helpful', 'Cheerful', 'Careful']],
    ['Kinds of Storms', ['Blizzard', 'Tornado', 'Hurricane']],
    ['Things With Keys', ['Piano', 'Keyboard', 'Padlock']],
  ], 'Look for the -FUL suffix, wild weather, and objects that use keys!'),
  mkBoard('wg2-06', 3, [
    ['Baby Animals', ['Puppy', 'Kitten', 'Duckling']],
    ['Shapes With Corners', ['Triangle', 'Hexagon', 'Rectangle']],
    ['Words With Silent K', ['Knight', 'Knife', 'Knee']],
  ], 'Notice the silent K at the start of 3 words!'),
  mkBoard('wg2-07', 3, [
    ['Things With Wings', ['Eagle', 'Dragonfly', 'Airplane']],
    ['Modes of Water Travel', ['Canoe', 'Submarine', 'Ferry']],
    ['Words Starting With UN-', ['Unlock', 'Unwrap', 'Untie']],
  ], 'Separate the UN- action words from things in the air and on the water!'),
  mkBoard('wg2-08', 3, [
    ['Things That Bounce', ['Basketball', 'Trampoline', 'Kangaroo']],
    ['Gems & Jewels', ['Ruby', 'Emerald', 'Sapphire']],
    ['Rooms in a House', ['Kitchen', 'Attic', 'Basement']],
  ], 'Group the sparkly gems, house rooms, and bouncy things!'),

  // 8 boards: 3 groups of 4 (12 tiles)
  mkBoard('wg2-09', 4, [
    ['Things at a Playground', ['Swing', 'Slide', 'Seesaw', 'Sandbox']],
    ['Four Seasons', ['Spring', 'Summer', 'Autumn', 'Winter']],
    ['Words That Rhyme With "LIGHT"', ['Bright', 'Flight', 'Night', 'Sight']],
  ], 'Find the 4 seasons and the 4 -IGHT rhyming words!'),
  mkBoard('wg2-10', 4, [
    ['Directions on a Compass', ['North', 'South', 'East', 'West']],
    ['Compound Words With "SNOW"', ['Snowball', 'Snowflake', 'Snowplow', 'Snowshoe']],
    ['Citrus Fruits', ['Lemon', 'Lime', 'Orange', 'Grapefruit']],
  ], 'Compass directions, SNOW compounds, and tangy citrus fruits!'),
  mkBoard('wg2-11', 4, [
    ['Things Made of Paper', ['Origami', 'Newspaper', 'Envelope', 'Notebook']],
    ['Sports With a Ball', ['Baseball', 'Soccer', 'Volleyball', 'Tennis']],
    ['Animals With Stripes', ['Zebra', 'Tiger', 'Chipmunk', 'Clownfish']],
  ], 'Spot the 4 striped animals and 4 paper items!'),
  mkBoard('wg2-12', 4, [
    ['Units of Time', ['Second', 'Minute', 'Hour', 'Century']],
    ['Camping Gear', ['Lantern', 'Tent', 'Backpack', 'Sleeping Bag']],
    ['Words Ending in -LESS', ['Fearless', 'Endless', 'Spotless', 'Harmless']],
  ], 'Look for the -LESS suffix, clock/calendar time units, and camping supplies!'),
  mkBoard('wg2-13', 4, [
    ['Things That Glow', ['Firefly', 'Lantern', 'Flashlight', 'Neon']],
    ['Types of Trees', ['Oak', 'Maple', 'Pine', 'Willow']],
    ['Fairy Tale Characters', ['Dragon', 'Wizard', 'Giant', 'Mermaid']],
  ], 'Sort glowing light sources, forest trees, and storybook creatures!'),
  mkBoard('wg2-14', 4, [
    ['Parts of a Plant', ['Root', 'Stem', 'Leaf', 'Petal']],
    ['Board Games', ['Chess', 'Checkers', 'Scrabble', 'Clue']],
    ['Ways to Move Fast', ['Sprint', 'Dash', 'Zoom', 'Gallop']],
  ], 'Group botany parts, tabletop games, and speedy action verbs!'),
  mkBoard('wg2-15', 4, [
    ['Things With Shells', ['Turtle', 'Snail', 'Walnut', 'Clam']],
    ['Art Materials', ['Chalk', 'Clay', 'Watercolor', 'Pastel']],
    ['Coins & Money', ['Penny', 'Nickel', 'Dime', 'Quarter']],
  ], 'Watch closely — a walnut has a hard shell just like turtles and snails!'),
  mkBoard('wg2-16', 4, [
    ['Words With "STAR"', ['Starfish', 'Starlight', 'Stargaze', 'Starship']],
    ['Arctic Animals', ['Polar Bear', 'Walrus', 'Narwhal', 'Arctic Fox']],
    ['Things With Hands or Arms', ['Clock', 'Octopus', 'Chair', 'Robot']],
  ], 'A clock has hands and a chair has arms — look for clever connections!'),
];

// =========================================================================
// TIER 3 (Challenger, Ages 9–10): 16 boards (8 × 3×4, 8 × 4×4)
// =========================================================================
export const TIER3_BOARDS = [
  // 8 boards: 3 groups of 4 (12 tiles)
  mkBoard('wg3-01', 4, [
    ['Palindromes (Same Forward & Back)', ['Kayak', 'Level', 'Radar', 'Civic']],
    ['Simple Machines', ['Lever', 'Pulley', 'Wedge', 'Ramp']],
    ['Words After "FIRE"', ['Fly', 'Works', 'Truck', 'Place']],
  ], 'Read each word backward — 4 of them spell the exact same word in reverse!'),
  mkBoard('wg3-02', 4, [
    ['Homophones of Numbers', ['Won', 'Ate', 'For', 'Too']],
    ['Metric Units', ['Meter', 'Gram', 'Liter', 'Celsius']],
    ['Words Before "BOARD"', ['Skate', 'Chalk', 'Card', 'Key']],
  ], 'Say WON, ATE, FOR, TOO aloud — they sound like 1, 8, 4, 2!'),
  mkBoard('wg3-03', 4, [
    ['Greek Root "TELE" (Far)', ['Telescope', 'Telephone', 'Telegraph', 'Teleport']],
    ['Landforms', ['Canyon', 'Plateau', 'Peninsula', 'Glacier']],
    ['Synonyms for "Brave"', ['Bold', 'Fearless', 'Heroic', 'Daring']],
  ], 'Spot the TELE- family, Earth landforms, and courage synonyms!'),
  mkBoard('wg3-04', 4, [
    ['Things With Rings', ['Saturn', 'Tree Trunk', 'Telephone', 'Olympics']],
    ['Types of Triangles', ['Acute', 'Obtuse', 'Right', 'Equilateral']],
    ['Words Before "CAKE"', ['Pan', 'Cup', 'Cheese', 'Short']],
  ], 'Think creatively about what kind of "ring" Saturn, trees, and phones each have!'),
  mkBoard('wg3-05', 4, [
    ['Words With Double Letters', ['Balloon', 'Puddle', 'Mitten', 'Compass']],
    ['Parts of Speech', ['Noun', 'Verb', 'Adjective', 'Adverb']],
    ['Renewable Energy', ['Solar', 'Wind', 'Hydro', 'Geothermal']],
  ], 'Check spellings for twin letters (LL, DD, TT, SS), grammar terms, and green energy!'),
  mkBoard('wg3-06', 4, [
    ['Words After "WATER"', ['Fall', 'Melon', 'Proof', 'Color']],
    ['Musical Dynamics', ['Forte', 'Piano', 'Crescendo', 'Staccato']],
    ['World Continents', ['Africa', 'Europe', 'Antarctica', 'Asia']],
  ], 'Try putting "WATER" in front of words to uncover the hidden compound group!'),
  mkBoard('wg3-07', 4, [
    ['Water Cycle Steps', ['Evaporation', 'Condensation', 'Precipitation', 'Collection']],
    ['Mythical Creatures', ['Phoenix', 'Griffin', 'Pegasus', 'Kraken']],
    ['Words Before "HOUSE"', ['Light', 'Green', 'Tree', 'Dog']],
  ], 'Match the 4 science cycle stages, 4 legends, and 4 ___HOUSE words!'),
  mkBoard('wg3-08', 4, [
    ['Things Measured in Degrees', ['Angle', 'Fever', 'Oven', 'Latitude']],
    ['Punctuation Marks', ['Comma', 'Colon', 'Hyphen', 'Apostrophe']],
    ['Greek Root "BIO" (Life)', ['Biology', 'Biography', 'Biome', 'Biodegrade']],
  ], 'Angles, temperatures, and latitude lines are all measured in degrees!'),

  // 8 boards: 4 groups of 4 (16 tiles!)
  mkBoard('wg3-09', 4, [
    ['Planets in Our Solar System', ['Venus', 'Mars', 'Neptune', 'Uranus']],
    ['Things With Teeth', ['Comb', 'Zipper', 'Saw', 'Shark']],
    ['Words Ending in -OLOGY', ['Geology', 'Ecology', 'Zoology', 'Chronology']],
    ['Words Before "BALL"', ['Foot', 'Snow', 'Basket', 'Crystal']],
  ], 'Look for objects that have metaphorical "teeth" (comb, zipper, saw) and -OLOGY sciences!'),
  mkBoard('wg3-10', 4, [
    ['Types of Clouds', ['Cumulus', 'Cirrus', 'Stratus', 'Nimbus']],
    ['Chess Pieces', ['Rook', 'Bishop', 'Knight', 'Pawn']],
    ['Synonyms for "Quick"', ['Swift', 'Brisk', 'Nimble', 'Rapid']],
    ['Words After "SUN"', ['Dial', 'Set', 'Flower', 'Burn']],
  ], 'Group the weather clouds, chess pieces, speed words, and SUN___ compounds!'),
  mkBoard('wg3-11', 4, [
    ['States of Matter', ['Solid', 'Liquid', 'Gas', 'Plasma']],
    ['Orchestra Strings', ['Violin', 'Viola', 'Cello', 'Harp']],
    ['Words Containing "ANT"', ['Giant', 'Plant', 'Lantern', 'Elephant']],
    ['Geometry Polygons', ['Pentagon', 'Octagon', 'Rhombus', 'Trapezoid']],
  ], 'Peek inside the spelling of GIANT, PLANT, LANTERN, and ELEPHANT — all hide "ANT"!'),
  mkBoard('wg3-12', 4, [
    ['Famous World Rivers', ['Nile', 'Amazon', 'Danube', 'Thames']],
    ['Kitchen Spices', ['Cinnamon', 'Ginger', 'Paprika', 'Nutmeg']],
    ['Words With Silent Letters', ['Gnome', 'Wrist', 'Thumb', 'Island']],
    ['Words Before "TIME"', ['Bed', 'Half', 'Lunch', 'Over']],
  ], 'Notice the silent G, W, B, and S in GNOME, WRIST, THUMB, ISLAND!'),
  mkBoard('wg3-13', 4, [
    ['Bones in the Body', ['Skull', 'Rib', 'Femur', 'Spine']],
    ['Kinds of Poetry', ['Haiku', 'Limerick', 'Sonnet', 'Acrostic']],
    ['Words After "BACK"', ['Pack', 'Yard', 'Bone', 'Stage']],
    ['Precious Metals', ['Gold', 'Silver', 'Platinum', 'Copper']],
  ], 'Watch out for "Bone" — it belongs with BACK___ (Backbone), leaving Skull/Rib/Femur/Spine for skeleton bones!'),
  mkBoard('wg3-14', 4, [
    ['Types of Rocks', ['Granite', 'Basalt', 'Limestone', 'Marble']],
    ['Words Before "LIGHT"', ['Flash', 'Moon', 'Spot', 'Traffic']],
    ['Card Games', ['Uno', 'Solitaire', 'Hearts', 'Rummy']],
    ['Synonyms for "Tiny"', ['Minute', 'Microscopic', 'Petite', 'Miniature']],
  ], 'Group geology rocks, card games, tiny synonyms, and ___LIGHT words!'),
  mkBoard('wg3-15', 4, [
    ['Parts of a Ship', ['Bow', 'Stern', 'Mast', 'Rudder']],
    ['Math Operations', ['Sum', 'Difference', 'Product', 'Quotient']],
    ['Words Starting With "PRE-"', ['Predict', 'Preview', 'Prehistoric', 'Prevent']],
    ['Things With Scales', ['Dragon', 'Salmon', 'Justice', 'Piano']],
  ], 'Both musical scales, fish scales, and weighing scales share the word "scale"!'),
  mkBoard('wg3-16', 4, [
    ['Weather Instruments', ['Barometer', 'Thermometer', 'Anemometer', 'Rain Gauge']],
    ['Animals That Hibernate', ['Grizzly', 'Hedgehog', 'Groundhog', 'Dormouse']],
    ['Words After "BOOK"', ['Mark', 'Worm', 'Shelf', 'Case']],
    ['Classic Fairy Tales', ['Cinderella', 'Rapunzel', 'Pinocchio', 'Aladdin']],
  ], 'Watch "Worm" — it pairs with BOOK (Bookworm) rather than animals that hibernate!'),
];

// =========================================================================
// TIER 4 (Trailblazer, Ages 11+): 16 full 4×4 boards with clever red herrings!
// =========================================================================
export const TIER4_BOARDS = [
  mkBoard('wg4-01', 4, [
    ['Chemical Elements', ['Neon', 'Argon', 'Mercury', 'Cobalt']],
    ['Planets Beyond Earth', ['Mars', 'Jupiter', 'Saturn', 'Neptune']],
    ['Words Before "STONE"', ['Mile', 'Corner', 'Birth', 'Key']],
    ['Words With Silent "B"', ['Subtle', 'Doubt', 'Crumb', 'Plumber']],
  ], 'Red-herring check: Mercury could look like a planet, but 4 outer planets are already here — Mercury joins the Chemical Elements!'),
  mkBoard('wg4-02', 4, [
    ['Anagrams of "POST"', ['Spot', 'Stop', 'Pots', 'Tops']],
    ['Words Before "WORK"', ['Clock', 'Frame', 'Team', 'Fire']],
    ['Literary Devices', ['Metaphor', 'Irony', 'Hyperbole', 'Alliteration']],
    ['Parts of a Cell', ['Nucleus', 'Membrane', 'Ribosome', 'Vacuole']],
  ], 'Rearrange the letters P-O-S-T to unlock the anagram quartet!'),
  mkBoard('wg4-03', 4, [
    ['Words Starting With a Body Part', ['Headline', 'Footprint', 'Handshake', 'Heartbeat']],
    ['Prime Numbers', ['Eleven', 'Thirteen', 'Seventeen', 'Nineteen']],
    ['Greek Root "GRAPH" (Write)', ['Autograph', 'Cartography', 'Seismograph', 'Calligraphy']],
    ['Things That Have Keys', ['Map', 'Encryption', 'Piano', 'Florida']],
  ], 'Think laterally: Florida Keys, a Map Key, Encryption Key, and Piano Keys!'),
  mkBoard('wg4-04', 4, [
    ['Words After "BLACK"', ['Hole', 'Smith', 'Board', 'Berry']],
    ['Shades of Blue', ['Azure', 'Indigo', 'Cerulean', 'Navy']],
    ['3D Geometric Solids', ['Cylinder', 'Prism', 'Cone', 'Tetrahedron']],
    ['Words Ending in Silent "T"', ['Ballet', 'Gourmet', 'Depot', 'Rapport']],
  ], 'French-origin loanwords (Ballet, Gourmet, Depot, Rapport) all end in a silent T!'),
  mkBoard('wg4-05', 4, [
    ['Scientific Effects & Biases', ['Placebo', 'Doppler', 'Greenhouse', 'Domino']],
    ['Prefixes Meaning Numbers', ['Mono', 'Bi', 'Tri', 'Quad']],
    ['Things With a "Bridge"', ['Guitar', 'Nose', 'Ship', 'Highway']],
    ['Words Before "LINE"', ['Dead', 'Punch', 'Sky', 'Time']],
  ], 'A guitar, your nose, a ship captain’s deck, and a highway all have a "bridge"!'),
  mkBoard('wg4-06', 4, [
    ['Words Containing a Hidden Color', ['Blueprint', 'Redwood', 'Blackmail', 'Silverware']],
    ['Classical Elements (Ancient)', ['Earth', 'Water', 'Air', 'Fire']],
    ['Parts of an Atom', ['Proton', 'Neutron', 'Electron', 'Quark']],
    ['Words After "PAPER"', ['Clip', 'Weight', 'Trail', 'Back']],
  ], 'Check the first half of Blueprint, Redwood, Blackmail, and Silverware — all start with a color!'),
  mkBoard('wg4-07', 4, [
    ['Things That Can Be "Cracked"', ['Code', 'Walnut', 'Joke', 'Dawn']],
    ['Famous Scientists', ['Curie', 'Newton', 'Darwin', 'Galileo']],
    ['Units of Force / Physics', ['Joule', 'Watt', 'Ohm', 'Hertz']],
    ['Words Before "FALL"', ['Water', 'Free', 'Rain', 'Wind']],
  ], 'Red-herring check: Newton is both a scientist AND a physics unit — count 4 other SI units (Joule/Watt/Ohm/Hertz) so Newton stays with Scientists!'),
  mkBoard('wg4-08', 4, [
    ['Homophones of Body Parts', ['I', 'Hare', 'Waste', 'Vane']],
    ['Geometry & Line Terms', ['Parallel', 'Tangent', 'Perpendicular', 'Bisector']],
    ['Words After "OVER"', ['Flow', 'Cast', 'Look', 'Take']],
    ['World Deserts', ['Sahara', 'Gobi', 'Atacama', 'Kalahari']],
  ], 'Say I (eye), HARE (hair), WASTE (waist), and VANE (vein) aloud — all sound like body parts!'),
  mkBoard('wg4-09', 4, [
    ['Words Before "POINT"', ['Break', 'Check', 'Flash', 'View']],
    ['Tectonic & Earth Terms', ['Magma', 'Mantle', 'Fault', 'Seismic']],
    ['Words With "ICE" Inside', ['Advice', 'Practice', 'Novice', 'Solstice']],
    ['Types of Symmetry / Transforms', ['Rotation', 'Reflection', 'Translation', 'Dilation']],
  ], 'Look closely at ADVICE, PRACTICE, NOVICE, SOLSTICE — every one ends in ICE!'),
  mkBoard('wg4-10', 4, [
    ['Things With a "Crown"', ['Monarch', 'Tooth', 'Tree', 'Chess Queen']],
    ['Latin Root "PORT" (Carry)', ['Portable', 'Export', 'Transport', 'Portfolio']],
    ['Musical Clefs & Notation', ['Treble', 'Bass', 'Tempo', 'Octave']],
    ['Words Before "SHIP"', ['Flag', 'Friend', 'Scholar', 'Craft']],
  ], 'A tooth, a tree canopy, a monarch, and a chess queen all feature a crown!'),
  mkBoard('wg4-11', 4, [
    ['Words That Are Palindromes', ['Refer', 'Rotor', 'Tenet', 'Madam']],
    ['Logic & Debate Terms', ['Premise', 'Fallacy', 'Rebuttal', 'Evidence']],
    ['Words After "COLD"', ['Snap', 'Feet', 'Case', 'Front']],
    ['Layers of Atmosphere', ['Troposphere', 'Stratosphere', 'Mesosphere', 'Exosphere']],
  ], 'Notice the 4 -SPHERE atmosphere layers and 4 exact palindromes!'),
  mkBoard('wg4-12', 4, [
    ['Words Before "STORM"', ['Brain', 'Sand', 'Barn', 'Fire']],
    ['Famous Ancient Wonders', ['Colossus', 'Lighthouse', 'Pyramids', 'Gardens']],
    ['Greek Root "CHRON" (Time)', ['Chronicle', 'Synchronize', 'Chronic', 'Anachronism']],
    ['Things With a "Needle"', ['Compass', 'Pine Tree', 'Record Player', 'Syringe']],
  ], 'Compass, pine tree, vinyl player, and sewing/medical kits all rely on a needle!'),
  mkBoard('wg4-13', 4, [
    ['Words After "MASTER"', ['Mind', 'Piece', 'Key', 'Plan']],
    ['Words With Double Vowels', ['Vacuum', 'Balloon', 'Cooperate', 'Breeze']],
    ['Mathematical Curves', ['Parabola', 'Ellipse', 'Hyperbola', 'Spiral']],
    ['Ocean & Coastal Features', ['Abyssal', 'Tidal', 'Estuary', 'Atoll']],
  ], 'Look closely at VACUUM (uu), BALLOON (oo), COOPERATE (oo), and BREEZE (ee)!'),
  mkBoard('wg4-14', 4, [
    ['Words Before "PROOF"', ['Water', 'Sound', 'Fool', 'Fire']],
    ['Ecosystem Roles', ['Producer', 'Consumer', 'Decomposer', 'Scavenger']],
    ['Greek Size & Self Prefixes', ['Micro', 'Macro', 'Hyper', 'Auto']],
    ['Things That Have a "Mouth"', ['River', 'Cave', 'Volcano', 'Jar']],
  ], 'Rivers, caves, volcanoes, and jars all have an opening called a "mouth"!'),
  mkBoard('wg4-15', 4, [
    ['Words Before "FIELD"', ['Force', 'Gravity', 'Magnetic', 'Corn']],
    ['Typography & Punctuation', ['Ellipsis', 'Semicolon', 'Italics', 'Asterisk']],
    ['Latin Root "SPEC" (Look)', ['Inspect', 'Spectacle', 'Perspective', 'Retrospect']],
    ['Night-Sky Constellations', ['Orion', 'Cassiopeia', 'Draco', 'Cygnus']],
  ], 'Spot the 4 night-sky constellations and 4 SPEC (look/see) words!'),
  mkBoard('wg4-16', 4, [
    ['Words After "SILVER"', ['Lining', 'Ware', 'Spoon', 'Screen']],
    ['Cognitive & Math Concepts', ['Algorithm', 'Heuristic', 'Axiom', 'Theorem']],
    ['Things With "Leaves"', ['Maple', 'Table', 'Book', 'Tea']],
    ['Words With Silent "G"', ['Align', 'Design', 'Campaign', 'Foreign']],
  ], 'A dining table has extendable leaves, a book has paper leaves, and tea & maples have plant leaves!'),
];

export const ALL_WORD_GROUP_BANKS = {
  1: TIER1_BOARDS,
  2: TIER2_BOARDS,
  3: TIER3_BOARDS,
  4: TIER4_BOARDS,
};

function pickTwoBoardsForTier(tier, recentSigs) {
  const bank = ALL_WORD_GROUP_BANKS[tier] || TIER4_BOARDS;
  const pickFrom = (subset, excludeId = null) => {
    const fresh = subset.filter((b) => !recentSigs.includes(b.id) && b.id !== excludeId);
    const pool = fresh.length > 0 ? fresh : subset.filter((b) => b.id !== excludeId);
    return shuffle(pool)[0] || subset[0];
  };

  if (tier === 1) {
    // Round 1: friendly 2-group (6 tiles); Round 2: 3-group (9 tiles)
    const b1 = pickFrom(bank.filter((b) => b.groups.length === 2));
    const b2 = pickFrom(bank.filter((b) => b.groups.length === 3), b1.id);
    return [b1, b2];
  }
  if (tier === 2) {
    // Round 1: 3×3 (9 tiles); Round 2: 3×4 (12 tiles)
    const b1 = pickFrom(bank.filter((b) => b.groupSize === 3));
    const b2 = pickFrom(bank.filter((b) => b.groupSize === 4), b1.id);
    return [b1, b2];
  }
  if (tier === 3) {
    // Round 1: 3×4 (12 tiles); Round 2: full 4×4 (16 tiles)
    const b1 = pickFrom(bank.filter((b) => b.groups.length === 3));
    const b2 = pickFrom(bank.filter((b) => b.groups.length === 4), b1.id);
    return [b1, b2];
  }
  // Tier 4: 2 distinct full 4×4 lateral-thinking boards
  const b1 = pickFrom(bank);
  const b2 = pickFrom(bank, b1.id);
  return [b1, b2];
}

export function generateSession(tier = 1, profile = null) {
  const scopeKey = `word-groups:${tier}`;
  const recentSigs = getRecentPuzzleSigs(profile, scopeKey);
  const picked = pickTwoBoardsForTier(tier, recentSigs);

  recordRecentPuzzleSigs(
    profile,
    scopeKey,
    picked.map((b) => b.id),
    14
  );

  return picked.map((board) => {
    const tiles = shuffle(
      board.groups.flatMap((g, gIdx) =>
        g.words.map((word) => ({
          word,
          groupIdx: gIdx,
        }))
      )
    );
    return {
      kind: 'word-groups',
      tier,
      id: board.id,
      signature: board.id,
      groupSize: board.groupSize,
      groups: board.groups,
      tiles,
      prompt: `Find ${board.groups.length} hidden groups of ${board.groupSize} connected words!`,
      speakPrompt: `Tap ${board.groupSize} words that belong together in the same group, then press Check Group!`,
      strategyTip: board.tip,
    };
  });
}

export function renderRound(container, round, callbacks) {
  let solved = false;
  let wrongGuesses = 0;
  const solvedGroupIdxs = [];
  let remainingTiles = round.tiles.slice();
  const selectedWords = new Set();

  const wrap = document.createElement('div');
  wrap.className = 'wg-wrap';

  const solvedHost = document.createElement('div');
  solvedHost.className = 'wg-solved-list';
  wrap.appendChild(solvedHost);

  const gridEl = document.createElement('div');
  gridEl.className = `wg-grid cols-${round.groupSize}`;
  wrap.appendChild(gridEl);

  const controls = document.createElement('div');
  controls.className = 'wg-controls';

  const submitBtn = document.createElement('button');
  submitBtn.type = 'button';
  submitBtn.className = 'btn btn-primary';
  submitBtn.id = 'wg-submit-btn';
  submitBtn.textContent = `Check Group (0/${round.groupSize})`;

  const shuffleBtn = document.createElement('button');
  shuffleBtn.type = 'button';
  shuffleBtn.className = 'btn btn-secondary';
  shuffleBtn.textContent = 'Shuffle';

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'btn btn-secondary';
  clearBtn.textContent = 'Clear';

  controls.appendChild(submitBtn);
  controls.appendChild(shuffleBtn);
  controls.appendChild(clearBtn);
  wrap.appendChild(controls);

  function stripEmojiForSpeech(w) {
    return w.replace(/^[^\w]+/, '').trim();
  }

  function draw() {
    // Render solved category banners cleanly at top
    solvedHost.innerHTML = solvedGroupIdxs
      .map((gIdx) => {
        const g = round.groups[gIdx];
        return `
          <div class="wg-banner band-${g.band % 4} animate-pop">
            <div class="wg-banner-title">${g.title}</div>
            <div class="wg-banner-words">${g.words.join(' · ')}</div>
          </div>
        `;
      })
      .join('');

    // Render remaining unsolved tiles
    gridEl.innerHTML = '';
    gridEl.hidden = remainingTiles.length === 0;
    remainingTiles.forEach((tile) => {
      const isSel = selectedWords.has(tile.word);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `wg-tile ${isSel ? 'is-selected' : ''} ${round.tier === 1 ? 'tier1-tile' : ''}`;
      btn.dataset.word = tile.word;
      btn.setAttribute('aria-pressed', String(isSel));
      btn.textContent = tile.word;
      btn.addEventListener('click', () => {
        if (solved) return;
        if (selectedWords.has(tile.word)) {
          callbacks.playClick();
          selectedWords.delete(tile.word);
        } else if (selectedWords.size < round.groupSize) {
          callbacks.playClick();
          selectedWords.add(tile.word);
          if (callbacks.profile?.readAloud) {
            speakText(stripEmojiForSpeech(tile.word));
          }
        }
        draw();
      });
      gridEl.appendChild(btn);
    });

    submitBtn.disabled = solved || selectedWords.size !== round.groupSize;
    submitBtn.textContent = `Check Group (${selectedWords.size}/${round.groupSize})`;
    shuffleBtn.disabled = solved || remainingTiles.length === 0;
    clearBtn.disabled = solved || selectedWords.size === 0;
  }

  submitBtn.addEventListener('click', () => {
    if (solved || selectedWords.size !== round.groupSize) return;
    const pickedTiles = remainingTiles.filter((t) => selectedWords.has(t.word));
    const countsByGroup = {};
    for (const t of pickedTiles) {
      countsByGroup[t.groupIdx] = (countsByGroup[t.groupIdx] || 0) + 1;
    }

    const matchedEntry = Object.entries(countsByGroup).find(
      ([, cnt]) => cnt === round.groupSize
    );

    if (matchedEntry) {
      const gIdx = Number(matchedEntry[0]);
      solvedGroupIdxs.push(gIdx);
      remainingTiles = remainingTiles.filter((t) => t.groupIdx !== gIdx);
      selectedWords.clear();

      // Auto-reveal the final single remaining group to eliminate tedious last-row clicking!
      if (remainingTiles.length === round.groupSize) {
        const lastGIdx = remainingTiles[0].groupIdx;
        solvedGroupIdxs.push(lastGIdx);
        remainingTiles = [];
      }

      if (remainingTiles.length === 0) {
        solved = true;
        draw();
        // Forgiving calm studio policy: 1 exploratory "one away!" slip on 4-group boards stays clean!
        const allowedSlips = round.groups.length >= 4 ? 1 : 0;
        callbacks.onCorrect(
          wrongGuesses <= allowedSlips,
          `All ${round.groups.length} word groups unlocked! Sharp eye for hidden links!`
        );
      } else {
        callbacks.playClick();
        draw();
      }
      return;
    }

    wrongGuesses += 1;
    const maxOverlap = Math.max(...Object.values(countsByGroup));
    const isOneAway = maxOverlap === round.groupSize - 1;
    gridEl.classList.add('wg-shake');
    setTimeout(() => gridEl.classList.remove('wg-shake'), 320);

    callbacks.onRetry(
      isOneAway
        ? `So close — ONE AWAY! ${round.groupSize - 1} of those words belong together; swap just 1!`
        : 'Not a matching group yet — try shuffling the tiles or spotting the clearest category first!'
    );
  });

  shuffleBtn.addEventListener('click', () => {
    if (solved) return;
    callbacks.playClick();
    remainingTiles = shuffle(remainingTiles);
    draw();
  });

  clearBtn.addEventListener('click', () => {
    if (solved) return;
    callbacks.playClick();
    selectedWords.clear();
    draw();
  });

  draw();
  container.appendChild(wrap);
}
