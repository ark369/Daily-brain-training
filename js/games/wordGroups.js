/**
 * Word Groups (WordCraft Pillar — Kid-Friendly NYT Connections)
 * 128 hand-crafted, ambiguity-audited word-grouping boards (32 per tier!):
 * - Tier 1 (Sprout, Ages 5–6): Picture-assisted 2×3 (6 tiles) & 3×3 (9 tiles) boards with tap-to-hear audio!
 * - Tier 2 (Explorer, Ages 7–8): 3×3 (9 tiles) & 3×4 (12 tiles) semantic & word-pattern boards.
 * - Tier 3 (Challenger, Ages 9–10): 3×4 (12 tiles) & 4×4 (16 tiles) wordplay, roots & knowledge boards.
 * - Tier 4 (Trailblazer, Ages 11+): Full 4×4 (16 tiles) clever lateral-thinking & red-herring boards!
 */

import { shuffle } from './utils.js';
import { speakText, playCorrect, playSwitch } from '../audio.js';
import {
  selectSpacedWords,
  recordWordAttempt,
  getTodayKey,
  getRecentPuzzleSigs,
  recordRecentPuzzleSigs,
  pickFreshFromPool,
} from '../storage.js';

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
// TIER 1 (Sprout, Ages 5–6): 32 picture-assisted boards (16 × 2-group, 16 × 3-group)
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

  // 8 more friendly 2-group boards (6 tiles total)
  mkBoard('wg1-17', 3, [
    ['Zoo Animals', ['🦓 Zebra', '🐒 Monkey', '🦛 Hippo']],
    ['Snacks', ['🍿 Popcorn', '🧀 Cheese', '🥨 Pretzel']],
  ], 'Put the 3 zoo animals together and the 3 crunchy snacks together!'),
  mkBoard('wg1-18', 3, [
    ['Bathroom', ['🪥 Toothbrush', '🧼 Soap', '🛁 Tub']],
    ['Garden', ['🌻 Sunflower', '🌱 Sprout', '🪴 Pot']],
  ], 'Which 3 help you get clean, and which 3 grow in a garden?'),
  mkBoard('wg1-19', 3, [
    ['On a Boat', ['⚓ Anchor', '⛵ Sail', '🛟 Buoy']],
    ['Birthday Party', ['🎈 Balloon', '🎁 Gift', '🎂 Cake']],
  ], 'Sort the sailing gear from the birthday party treats!'),
  mkBoard('wg1-20', 3, [
    ['Yellow Foods', ['🍋 Lemon', '🌽 Corn', '🍌 Banana']],
    ['Tools', ['🔨 Hammer', '🔧 Wrench', '🪚 Saw']],
  ], 'Group the 3 yellow foods and the 3 building tools!'),
  mkBoard('wg1-21', 3, [
    ['Outer Space', ['🪐 Planet', '🚀 Rocket', '☄️ Comet']],
    ['Farm Foods', ['🥛 Milk', '🥚 Egg', '🍯 Honey']],
  ], 'Put the space things together and the yummy farm foods together!'),
  mkBoard('wg1-22', 3, [
    ['Baby Animals', ['🐣 Chick', '🐶 Puppy', '🐱 Kitten']],
    ['Clothes', ['👗 Dress', '🩳 Shorts', '🧢 Cap']],
  ], 'Sort the baby animals from the clothes you wear!'),
  mkBoard('wg1-23', 3, [
    ['Sea Treasures', ['🐚 Shell', '🦪 Pearl', '🪸 Coral']],
    ['Playtime', ['🎨 Paint', '🧩 Puzzle', '🎲 Dice']],
  ], 'Which 3 come from the ocean, and which 3 are fun games to play?'),
  mkBoard('wg1-24', 3, [
    ['Green Foods', ['🥦 Broccoli', '🥒 Pickle', '🍐 Pear']],
    ['Winter Fun', ['⛸️ Skate', '🛷 Sled', '⛷️ Ski']],
  ], 'Group the green foods together and the snowy winter sports together!'),

  // 16 friendly 3-group boards (9 tiles total)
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
  mkBoard('wg1-25', 3, [
    ['Small Pets', ['🐹 Hamster', '🐰 Bunny', '🐢 Turtle']],
    ['Desserts', ['🥧 Pie', '🍰 Cake', '🍮 Pudding']],
    ['Sky Weather', ['🌤️ Sun', '🌪️ Wind', '🌫️ Fog']],
  ], 'Sort the cozy pets, sweet desserts, and outdoor weather!'),
  mkBoard('wg1-26', 3, [
    ['Ocean Swimmers', ['🦈 Shark', '🐬 Dolphin', '🦑 Squid']],
    ['Fast Rides', ['🏎️ Racecar', '🚄 Train', '🚤 Speedboat']],
    ['Bedroom', ['🛏️ Bed', '⏰ Clock', '💡 Lamp']],
  ], 'Group sea swimmers, speedy rides, and bedroom things!'),
  mkBoard('wg1-27', 3, [
    ['Pizza Toppings', ['🧀 Cheese', '🍄 Mushroom', '🍅 Tomato']],
    ['Dinosaurs', ['🦖 T-Rex', '🦕 Bronto', '🥚 Dino Egg']],
    ['Shoes', ['👟 Sneaker', '🥾 Boot', '👡 Sandal']],
  ], 'Look for pizza toppings, dinosaurs, and footwear!'),
  mkBoard('wg1-28', 3, [
    ['Arctic Animals', ['🐻‍❄️ Polar Bear', '🦭 Seal', '🐧 Penguin']],
    ['Tropical Fruits', ['🍍 Pineapple', '🥝 Kiwi', '🥭 Mango']],
    ['Band Instruments', ['🎺 Trumpet', '🎻 Violin', '🎷 Sax']],
  ], 'Separate icy animals, sweet fruits, and musical instruments!'),
  mkBoard('wg1-29', 3, [
    ['Creepy Crawlies', ['🐛 Worm', '🦗 Cricket', '🕷️ Spider']],
    ['Lunch Foods', ['🥪 Sandwich', '🌮 Taco', '🍕 Pizza']],
    ['Park Rides', ['🚲 Bike', '🛴 Scooter', '🛹 Board']],
  ], 'Match the tiny critters, lunch foods, and wheeled rides!'),
  mkBoard('wg1-30', 3, [
    ['Farm Friends', ['🐴 Horse', '🐔 Hen', '🐐 Goat']],
    ['In a Kitchen', ['🍳 Pan', '🥣 Bowl', '🍴 Fork']],
    ['Books & Art', ['📖 Story', '✏️ Pencil', '🖍️ Crayon']],
  ], 'Group farm animals, kitchen helpers, and drawing/reading tools!'),
  mkBoard('wg1-31', 3, [
    ['Things That Grow', ['🌳 Oak', '🌷 Tulip', '🌵 Cactus']],
    ['Things That Shine', ['⭐ Star', '💎 Gem', '🔦 Flashlight']],
    ['Dairy Foods', ['🥛 Milk', '🧈 Butter', '🧀 Cheese']],
  ], 'Sort growing plants, bright shiny things, and dairy foods!'),
  mkBoard('wg1-32', 3, [
    ['Jungle Animals', ['🐯 Tiger', '🦍 Gorilla', '🦜 Macaw']],
    ['Morning Foods', ['🧇 Waffle', '🥯 Bagel', '🥣 Cereal']],
    ['Water Rides', ['⛵ Sailboat', '🛶 Canoe', '🚢 Ship']],
  ], 'Put jungle wildlife, breakfast foods, and water boats into 3 groups!'),
];

// =========================================================================
// TIER 2 (Explorer, Ages 7–8): 32 boards (16 × 3×3, 16 × 3×4)
// =========================================================================
export const TIER2_BOARDS = [
  // 16 boards: 3 groups of 3 (9 tiles)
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
  mkBoard('wg2-17', 3, [
    ['Words With "FIRE"', ['Firefly', 'Firewood', 'Firetruck']],
    ['Reptiles', ['Gecko', 'Iguana', 'Cobra']],
    ['Things With Pages', ['Atlas', 'Diary', 'Comic']],
  ], 'Spot the FIRE compound words, scaly reptiles, and reading books!'),
  mkBoard('wg2-18', 3, [
    ['Rhyme With "BOAT"', ['Coat', 'Goat', 'Float']],
    ['Days of the Week', ['Monday', 'Thursday', 'Sunday']],
    ['Gardening Tools', ['Shovel', 'Trowel', 'Hose']],
  ], 'Say the words aloud — 3 of them rhyme cleanly with BOAT!'),
  mkBoard('wg2-19', 3, [
    ['Words Starting With RE-', ['Replay', 'Rebuild', 'Reread']],
    ['Coastal Land & Sea', ['Island', 'Reef', 'Harbor']],
    ['Things With Buttons', ['Coat', 'Remote', 'Elevator']],
  ], 'Look for RE- (do again) verbs, seaside places, and button-pushing things!'),
  mkBoard('wg2-20', 3, [
    ['Animals With Pouches', ['Kangaroo', 'Koala', 'Opossum']],
    ['Things With Strings', ['Harp', 'Violin', 'Kite']],
    ['Words With Silent W', ['Wrist', 'Write', 'Wrong']],
  ], 'Look closely at the first letter — 3 words start with a silent W!'),
  mkBoard('wg2-21', 3, [
    ['Words With "BOOK"', ['Bookmark', 'Bookshelf', 'Bookworm']],
    ['Cold-Weather Gear', ['Parka', 'Mittens', 'Earmuffs']],
    ['Units of Length', ['Inch', 'Foot', 'Yard']],
  ], 'Sort the BOOK compound words, snowy gear, and ruler length units!'),
  mkBoard('wg2-22', 3, [
    ['Things That Float', ['Cork', 'Raft', 'Rubber Duck']],
    ['Insects', ['Beetle', 'Cricket', 'Mantis']],
    ['Words Ending in -ER (People)', ['Baker', 'Painter', 'Teacher']],
  ], 'Look for -ER job words, six-legged insects, and buoyant water floaters!'),
  mkBoard('wg2-23', 3, [
    ['Rhyme With "RING"', ['King', 'Wing', 'Spring']],
    ['Types of Pasta', ['Spaghetti', 'Macaroni', 'Ravioli']],
    ['Things With Zippers', ['Backpack', 'Jacket', 'Tent']],
  ], 'Say the words aloud — 3 of them rhyme cleanly with RING!'),
  mkBoard('wg2-24', 3, [
    ['Words Starting With DIS-', ['Disagree', 'Dislike', 'Disappear']],
    ['Desert Features', ['Cactus', 'Dune', 'Oasis']],
    ['Things With Mirrors', ['Bathroom', 'Car', 'Telescope']],
  ], 'Find the DIS- opposite words, desert sights, and places/tools using mirrors!'),

  // 16 boards: 3 groups of 4 (12 tiles)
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
  ], 'Think creatively: not every shell belongs to an animal — one is a crunchy nut!'),
  mkBoard('wg2-16', 4, [
    ['Words With "STAR"', ['Starfish', 'Starlight', 'Stargaze', 'Starship']],
    ['Arctic Animals', ['Polar Bear', 'Walrus', 'Narwhal', 'Arctic Fox']],
    ['Things With Hands or Arms', ['Clock', 'Octopus', 'Chair', 'Robot']],
  ], 'Look for clever connections — some everyday objects borrow body-part words like hands or arms!'),
  mkBoard('wg2-25', 4, [
    ['Compound Words With "WATER"', ['Waterfall', 'Watermelon', 'Watercolor', 'Waterproof']],
    ['Animals With Spots', ['Leopard', 'Dalmatian', 'Giraffe', 'Ladybug']],
    ['Things That Tell Time', ['Watch', 'Sundial', 'Hourglass', 'Calendar']],
  ], 'Spot the WATER compound words, spotted animals, and timekeepers!'),
  mkBoard('wg2-26', 4, [
    ['Words That Rhyme With "TRAIN"', ['Brain', 'Chain', 'Grain', 'Plain']],
    ['Types of Berries', ['Blueberry', 'Raspberry', 'Strawberry', 'Blackberry']],
    ['Things With Wheels', ['Skateboard', 'Wheelbarrow', 'Tractor', 'Stroller']],
  ], 'Match the -AIN rhymes, sweet berries, and rolling wheeled things!'),
  mkBoard('wg2-27', 4, [
    ['Words Ending in -ABLE', ['Washable', 'Playable', 'Readable', 'Fixable']],
    ['Ocean Mammals', ['Whale', 'Dolphin', 'Otter', 'Manatee']],
    ['Parts of a House', ['Roof', 'Chimney', 'Porch', 'Hallway']],
  ], 'Look for the -ABLE suffix, swimming sea mammals, and parts of a house!'),
  mkBoard('wg2-28', 4, [
    ['Things That Stretch', ['Rubber Band', 'Slime', 'Slinky', 'Taffy']],
    ['Flightless Birds', ['Penguin', 'Ostrich', 'Kiwi', 'Emu']],
    ['School Subjects', ['Science', 'History', 'Music', 'Math']],
  ], 'Group stretchy items, birds that walk or swim instead of fly, and school classes!'),
  mkBoard('wg2-29', 4, [
    ['Words Starting With MIS-', ['Mistake', 'Misplace', 'Misspell', 'Misread']],
    ['Things Made of Glass', ['Aquarium', 'Window', 'Marble', 'Jar']],
    ['Animals That Hop', ['Frog', 'Rabbit', 'Grasshopper', 'Wallaby']],
  ], 'Notice the MIS- prefix meaning "wrongly", glass objects, and hopping animals!'),
  mkBoard('wg2-30', 4, [
    ['Compound Words With "FOOT"', ['Football', 'Footprint', 'Footstep', 'Footstool']],
    ['Weather Words', ['Breeze', 'Drizzle', 'Hail', 'Frost']],
    ['Band & Orchestra Instruments', ['Cello', 'Banjo', 'Clarinet', 'Oboe']],
  ], 'Sort the FOOT compounds, weather words, and musical instruments!'),
  mkBoard('wg2-31', 4, [
    ['Things With Stripes', ['Candy Cane', 'Crosswalk', 'Zebra', 'Bar Code']],
    ['Sweet Toppings', ['Honey', 'Syrup', 'Sprinkles', 'Whipped Cream']],
    ['City & Air Rides', ['Subway', 'Trolley', 'Helicopter', 'Blimp']],
  ], 'Spot the 4 striped patterns, 4 yummy toppings, and 4 ways to travel!'),
  mkBoard('wg2-32', 4, [
    ['Words Ending in -EST', ['Tallest', 'Fastest', 'Brightest', 'Loudest']],
    ['Things Found in Space', ['Comet', 'Asteroid', 'Nebula', 'Galaxy']],
    ['Things You Fold', ['Napkin', 'Map', 'Paper Plane', 'Blanket']],
  ], 'Look for -EST superlatives, space wonders, and things you fold neatly!'),
];

// =========================================================================
// TIER 3 (Challenger, Ages 9–10): 32 boards (16 × 3×4, 16 × 4×4)
// =========================================================================
export const TIER3_BOARDS = [
  // 16 boards: 3 groups of 4 (12 tiles)
  mkBoard('wg3-01', 4, [
    ['Palindromes (Same Forward & Back)', ['Kayak', 'Level', 'Radar', 'Civic']],
    ['Simple Machines', ['Lever', 'Pulley', 'Wedge', 'Ramp']],
    ['Words After "FIRE"', ['Fly', 'Works', 'Truck', 'Place']],
  ], 'Read each word backward — 4 of them spell the exact same word in reverse!'),
  mkBoard('wg3-02', 4, [
    ['Homophones of Numbers', ['Won', 'Ate', 'For', 'Too']],
    ['Metric Units', ['Meter', 'Gram', 'Liter', 'Celsius']],
    ['Words Before "BOARD"', ['Skate', 'Chalk', 'Card', 'Key']],
  ], 'Say the short words aloud — 4 of them sound just like counting numbers!'),
  mkBoard('wg3-03', 4, [
    ['Greek Root "TELE" (Far)', ['Telescope', 'Telephone', 'Telegraph', 'Teleport']],
    ['Landforms', ['Canyon', 'Plateau', 'Peninsula', 'Glacier']],
    ['Synonyms for "Brave"', ['Bold', 'Fearless', 'Heroic', 'Daring']],
  ], 'Spot the TELE- family, Earth landforms, and courage synonyms!'),
  mkBoard('wg3-04', 4, [
    ['Things With Rings', ['Saturn', 'Tree Trunk', 'Telephone', 'Olympics']],
    ['Types of Triangles', ['Acute', 'Obtuse', 'Right', 'Equilateral']],
    ['Words Before "CAKE"', ['Pan', 'Cup', 'Cheese', 'Short']],
  ], 'Think creatively about different kinds of "rings" — in space, in nature, in sound, and in sports!'),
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
  ], 'Think about measurement: 4 very different things on this board are measured in degrees!'),
  mkBoard('wg3-17', 4, [
    ['Latin Root "PORT" (Carry)', ['Portable', 'Transport', 'Export', 'Import']],
    ['Angles & Line Directions', ['Parallel', 'Perpendicular', 'Vertical', 'Diagonal']],
    ['Words After "SNOW"', ['Drift', 'Flake', 'Plow', 'Globe']],
  ], 'Spot the PORT (carry) word family, geometry lines, and SNOW___ words!'),
  mkBoard('wg3-18', 4, [
    ['Homophones of Animals', ['Bare', 'Dear', 'Flee', 'Bore']],
    ['Greek Root "GEO" (Earth)', ['Geology', 'Geography', 'Geometry', 'Geothermal']],
    ['Words Before "WAY"', ['High', 'Sub', 'Run', 'Hall']],
  ], 'Say the short words aloud — 4 of them sound just like wild animals!'),
  mkBoard('wg3-19', 4, [
    ['Things With a "Face"', ['Clock', 'Cliff', 'Cube', 'Coin']],
    ['Greek Root "PHOTO" (Light)', ['Photograph', 'Photon', 'Photosynthesis', 'Photocopy']],
    ['Synonyms for "Clever"', ['Shrewd', 'Witty', 'Ingenious', 'Bright']],
  ], 'Think about everyday objects that have a "face" — plus 4 PHOTO (light) words!'),
  mkBoard('wg3-20', 4, [
    ['Words Containing "EAR"', ['Pearl', 'Earth', 'Search', 'Heart']],
    ['Types of Bridges', ['Arch', 'Suspension', 'Beam', 'Truss']],
    ['Words After "STAR"', ['Dust', 'Fish', 'Gaze', 'Light']],
  ], 'Peek inside the spelling of each word — 4 of them hide the letters E-A-R!'),
  mkBoard('wg3-21', 4, [
    ['Water Roots "AQUA / HYDR"', ['Aquarium', 'Aqueduct', 'Hydrant', 'Hydroelectric']],
    ['Parts of a Volcano', ['Crater', 'Magma', 'Vent', 'Lava']],
    ['Words Before "PAPER"', ['News', 'Wall', 'Sand', 'Tissue']],
  ], 'Match the water-root vocabulary, volcano anatomy, and ___PAPER compounds!'),
  mkBoard('wg3-22', 4, [
    ['Greek Root "SCOPE" (Look/See)', ['Telescope', 'Microscope', 'Periscope', 'Kaleidoscope']],
    ['Famous Inventors & Scientists', ['Edison', 'Tesla', 'Curie', 'Wright']],
    ['Words After "RAIN"', ['Bow', 'Drop', 'Forest', 'Coat']],
  ], 'Spot the 4 -SCOPE viewing tools, 4 famous innovators, and 4 RAIN___ words!'),
  mkBoard('wg3-23', 4, [
    ['Things With "Branches"', ['Oak Tree', 'River', 'Library', 'Government']],
    ['Latin Root "RUPT" (Break)', ['Erupt', 'Interrupt', 'Disrupt', 'Bankrupt']],
    ['Earth Ecosystems', ['Tundra', 'Savanna', 'Wetland', 'Coral Reef']],
  ], 'Look for a shared metaphor — 4 very different things on this board can have "branches"!'),
  mkBoard('wg3-24', 4, [
    ['Prefix "SUB-" (Under)', ['Submarine', 'Subway', 'Submerge', 'Subzero']],
    ['Musical Tempo Terms', ['Allegro', 'Adagio', 'Presto', 'Andante']],
    ['Words Before "WORK"', ['Home', 'Team', 'Net', 'Art']],
  ], 'Group SUB- (under) words, Italian music speed marks, and ___WORK compounds!'),

  // 16 boards: 4 groups of 4 (16 tiles!)
  mkBoard('wg3-09', 4, [
    ['Planets in Our Solar System', ['Venus', 'Mars', 'Neptune', 'Uranus']],
    ['Things With Teeth', ['Comb', 'Zipper', 'Saw', 'Shark']],
    ['Words Ending in -OLOGY', ['Geology', 'Ecology', 'Zoology', 'Chronology']],
    ['Words Before "BALL"', ['Foot', 'Snow', 'Basket', 'Crystal']],
  ], 'Look for 4 things that have literal or metaphorical "teeth", plus 4 -OLOGY sciences!'),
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
  ], 'Peek inside the spelling of each word — 4 of them hide the tiny word "ANT"!'),
  mkBoard('wg3-12', 4, [
    ['Famous World Rivers', ['Nile', 'Amazon', 'Danube', 'Thames']],
    ['Kitchen Spices', ['Cinnamon', 'Ginger', 'Paprika', 'Nutmeg']],
    ['Words With Silent Letters', ['Gnome', 'Wrist', 'Thumb', 'Island']],
    ['Words Before "TIME"', ['Bed', 'Half', 'Lunch', 'Over']],
  ], 'Say each word slowly — 4 of them contain a sneaky silent letter (G, W, B, or S)!'),
  mkBoard('wg3-13', 4, [
    ['Bones in the Body', ['Skull', 'Rib', 'Femur', 'Spine']],
    ['Kinds of Poetry', ['Haiku', 'Limerick', 'Sonnet', 'Acrostic']],
    ['Words After "BACK"', ['Pack', 'Yard', 'Bone', 'Stage']],
    ['Precious Metals', ['Gold', 'Silver', 'Platinum', 'Copper']],
  ], 'Red-herring check: one word looks like it fits the skeleton group, but it pairs with BACK___ instead!'),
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
  mkBoard('wg3-25', 4, [
    ['Words After "HEAD"', ['Phones', 'Line', 'Start', 'Quarters']],
    ['Latin Root "DICT" (Speak)', ['Predict', 'Dictionary', 'Dictate', 'Verdict']],
    ['Layers of Earth', ['Crust', 'Mantle', 'Outer Core', 'Inner Core']],
    ['Parts of a Microscope', ['Eyepiece', 'Stage', 'Lens', 'Mirror']],
  ], 'Sort Earth layers, microscope parts, DICT (speak) words, and HEAD___ words!'),
  mkBoard('wg3-26', 4, [
    ['Words Before "ROOM"', ['Mush', 'Class', 'Ball', 'Sun']],
    ['Greek Root "ASTRO" (Star)', ['Astronaut', 'Astronomy', 'Asteroid', 'Astrophysics']],
    ['Synonyms for "Calm"', ['Serene', 'Tranquil', 'Placid', 'Peaceful']],
    ['Units of Weight & Mass', ['Ounce', 'Pound', 'Kilogram', 'Ton']],
  ], 'Watch "Mush" — it combines with ROOM to spell Mushroom!'),
  mkBoard('wg3-27', 4, [
    ['Things With "Wings"', ['Airplane', 'Museum', 'Butterfly', 'Theater']],
    ['Latin Root "TRACT" (Pull)', ['Tractor', 'Attract', 'Subtract', 'Extract']],
    ['Fractions & Ratios', ['Numerator', 'Denominator', 'Decimal', 'Percent']],
    ['Words After "SAND"', ['Box', 'Paper', 'Castle', 'Stone']],
  ], 'Think beyond flyers — two buildings/venues share the word "wings" with flying things!'),
  mkBoard('wg3-28', 4, [
    ['Words Containing "CAT"', ['Scatter', 'Catalog', 'Caterpillar', 'Location']],
    ['Greek Root "METER" (Measure)', ['Thermometer', 'Barometer', 'Perimeter', 'Odometer']],
    ['Elements of a Story', ['Plot', 'Setting', 'Conflict', 'Theme']],
    ['Words Before "BELL"', ['Door', 'Dumb', 'Blue', 'Cow']],
  ], 'Peek inside the spelling of each word — 4 of them hide the letters C-A-T!'),
  mkBoard('wg3-29', 4, [
    ['Things With a "Key"', ['Map', 'Piano', 'Diary', 'Crossword']],
    ['Latin Root "SCRIB / SCRIPT" (Write)', ['Scribble', 'Describe', 'Manuscript', 'Transcript']],
    ['Forms of Energy', ['Kinetic', 'Potential', 'Thermal', 'Electrical']],
    ['Words After "SIDE"', ['Walk', 'Kick', 'Line', 'Track']],
  ], 'Think of different kinds of "keys" — legends, musical notes, locks, and puzzle answers!'),
  mkBoard('wg3-30', 4, [
    ['Greek Root "AUTO" (Self)', ['Autograph', 'Autobiography', 'Autopilot', 'Automobile']],
    ['Parts of a Flower', ['Petal', 'Stamen', 'Pistil', 'Sepal']],
    ['Synonyms for "Huge"', ['Colossal', 'Immense', 'Gigantic', 'Vast']],
    ['Words Before "STONE"', ['Lime', 'Sand', 'Cobble', 'Mile']],
  ], 'Group AUTO- (self) words, flower botany parts, huge synonyms, and ___STONE words!'),
  mkBoard('wg3-31', 4, [
    ['Things That Can Be "Pitched"', ['Tent', 'Baseball', 'Voice', 'Idea']],
    ['Greek Root "PHONE" (Sound)', ['Microphone', 'Symphony', 'Megaphone', 'Xylophone']],
    ['World Mountain Ranges', ['Andes', 'Alps', 'Rockies', 'Himalayas']],
    ['Words After "MOON"', ['Beam', 'Light', 'Walk', 'Rise']],
  ], 'Test the verb "pitch" — 4 very different words here can all be pitched!'),
  mkBoard('wg3-32', 4, [
    ['Words Ending in "OWL"', ['Bowl', 'Growl', 'Prowl', 'Scowl']],
    ['Latin Roots "AUD / VIS"', ['Audible', 'Audience', 'Visible', 'Vision']],
    ['Map & Globe Terms', ['Legend', 'Scale', 'Latitude', 'Longitude']],
    ['Words Before "DROP"', ['Rain', 'Dew', 'Gum', 'Back']],
  ], 'Check the endings — 4 words on this board hide the bird "OWL" right at the end!'),
];

// =========================================================================
// TIER 4 (Trailblazer, Ages 11+): 32 full 4×4 boards with clever red herrings!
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
  ], 'Think laterally: 4 different tiles pair with the word "key" — in geography, music, maps, and codes!'),
  mkBoard('wg4-04', 4, [
    ['Words After "BLACK"', ['Hole', 'Smith', 'Board', 'Berry']],
    ['Shades of Blue', ['Azure', 'Indigo', 'Cerulean', 'Navy']],
    ['3D Geometric Solids', ['Cylinder', 'Prism', 'Cone', 'Tetrahedron']],
    ['Words Ending in Silent "T"', ['Ballet', 'Gourmet', 'Depot', 'Rapport']],
  ], 'Say the words aloud — 4 French-origin loanwords end with a silent T!'),
  mkBoard('wg4-05', 4, [
    ['Scientific Effects & Biases', ['Placebo', 'Doppler', 'Greenhouse', 'Domino']],
    ['Prefixes Meaning Numbers', ['Mono', 'Bi', 'Tri', 'Quad']],
    ['Things With a "Bridge"', ['Guitar', 'Nose', 'Ship', 'Highway']],
    ['Words Before "LINE"', ['Dead', 'Punch', 'Sky', 'Time']],
  ], 'Look for a shared double-meaning — 4 very different things here each have a "bridge"!'),
  mkBoard('wg4-06', 4, [
    ['Words Containing a Hidden Color', ['Blueprint', 'Redwood', 'Blackmail', 'Silverware']],
    ['Classical Elements (Ancient)', ['Earth', 'Water', 'Air', 'Fire']],
    ['Parts of an Atom', ['Proton', 'Neutron', 'Electron', 'Quark']],
    ['Words After "PAPER"', ['Clip', 'Weight', 'Trail', 'Back']],
  ], 'Check the first half of each compound word — 4 of them begin with a hidden color!'),
  mkBoard('wg4-07', 4, [
    ['Things That Can Be "Cracked"', ['Code', 'Walnut', 'Joke', 'Dawn']],
    ['Famous Scientists', ['Curie', 'Newton', 'Darwin', 'Galileo']],
    ['Units of Force / Physics', ['Joule', 'Watt', 'Ohm', 'Hertz']],
    ['Words Before "FALL"', ['Water', 'Free', 'Rain', 'Wind']],
  ], 'Red-herring check: one famous physicist is also a physics unit — count how many other SI units exist so every group gets 4!'),
  mkBoard('wg4-08', 4, [
    ['Homophones of Body Parts', ['I', 'Hare', 'Waste', 'Vane']],
    ['Geometry & Line Terms', ['Parallel', 'Tangent', 'Perpendicular', 'Bisector']],
    ['Words After "OVER"', ['Flow', 'Cast', 'Look', 'Take']],
    ['World Deserts', ['Sahara', 'Gobi', 'Atacama', 'Kalahari']],
  ], 'Say the short words aloud — 4 of them sound just like parts of your body!'),
  mkBoard('wg4-09', 4, [
    ['Words Before "POINT"', ['Break', 'Check', 'Flash', 'View']],
    ['Tectonic & Earth Terms', ['Magma', 'Mantle', 'Fault', 'Seismic']],
    ['Words With "ICE" Inside', ['Advice', 'Practice', 'Novice', 'Solstice']],
    ['Types of Symmetry / Transforms', ['Rotation', 'Reflection', 'Translation', 'Dilation']],
  ], 'Check the spelling at the end of each word — 4 of them hide the word "ICE"!'),
  mkBoard('wg4-10', 4, [
    ['Things With a "Crown"', ['Monarch', 'Tooth', 'Tree', 'Chess Queen']],
    ['Latin Root "PORT" (Carry)', ['Portable', 'Export', 'Transport', 'Portfolio']],
    ['Musical Clefs & Notation', ['Treble', 'Bass', 'Tempo', 'Octave']],
    ['Words Before "SHIP"', ['Flag', 'Friend', 'Scholar', 'Craft']],
  ], 'Look for a shared metaphor — 4 different things on this board feature a "crown"!'),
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
  ], 'Think of 4 very different things — in navigation, nature, music, and medicine — that rely on a "needle"!'),
  mkBoard('wg4-13', 4, [
    ['Words After "MASTER"', ['Mind', 'Piece', 'Key', 'Plan']],
    ['Words With Double Vowels', ['Vacuum', 'Balloon', 'Cooperate', 'Breeze']],
    ['Mathematical Curves', ['Parabola', 'Ellipse', 'Hyperbola', 'Spiral']],
    ['Ocean & Coastal Features', ['Abyssal', 'Tidal', 'Estuary', 'Atoll']],
  ], 'Scan the spelling closely — 4 words on this board contain a double vowel (uu, oo, or ee)!'),
  mkBoard('wg4-14', 4, [
    ['Words Before "PROOF"', ['Water', 'Sound', 'Fool', 'Fire']],
    ['Ecosystem Roles', ['Producer', 'Consumer', 'Decomposer', 'Scavenger']],
    ['Greek Size & Self Prefixes', ['Micro', 'Macro', 'Hyper', 'Auto']],
    ['Things That Have a "Mouth"', ['River', 'Cave', 'Volcano', 'Jar']],
  ], 'Look for a shared metaphor — 4 different places or containers have an opening called a "mouth"!'),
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
  ], 'Think of different meanings of "leaves" — in furniture, books, drinks, and trees!'),
  mkBoard('wg4-17', 4, [
    ['Words Containing a Hidden Number', ['Atone', 'Height', 'Often', 'Network']],
    ['Latin Root "JECT" (Throw)', ['Eject', 'Inject', 'Project', 'Trajectory']],
    ['Multi-Layer Cloud Types', ['Cumulonimbus', 'Cirrostratus', 'Altocumulus', 'Nimbostratus']],
    ['Words Before "GLASS"', ['Hour', 'Spy', 'Stained', 'Looking']],
  ], 'Scan inside the spelling of each word — 4 of them hide a spelled-out counting number!'),
  mkBoard('wg4-18', 4, [
    ['Things With a "Spine"', ['Book', 'Cactus', 'Porcupine', 'Skeleton']],
    ['Words After "CROSS"', ['Road', 'Word', 'Walk', 'Check']],
    ['Greek Root "PATH" (Feeling)', ['Empathy', 'Apathy', 'Sympathy', 'Antipathy']],
    ['Ancient Civilizations', ['Mesopotamia', 'Phoenicia', 'Carthage', 'Mycenae']],
  ], 'Think laterally: 4 very different things — in reading, plants, wildlife, and anatomy — have a "spine"!'),
  mkBoard('wg4-19', 4, [
    ['Anagrams of "STAR"', ['Arts', 'Rats', 'Tars', 'Tsar']],
    ['Words Before "MARK"', ['Bench', 'Land', 'Trade', 'Water']],
    ['Optical Phenomena', ['Refraction', 'Diffraction', 'Mirage', 'Aurora']],
    ['Latin Root "MIT / MISS" (Send)', ['Transmit', 'Emit', 'Omit', 'Mission']],
  ], 'Rearrange the 4 letters S-T-A-R in different orders to spot the anagram quartet!'),
  mkBoard('wg4-20', 4, [
    ['Things That Have "Hands"', ['Clock', 'Poker', 'Farm Crew', 'Bananas']],
    ['Words With Silent "P"', ['Psychology', 'Pneumonia', 'Receipt', 'Raspberry']],
    ['Latin Root "DUCT" (Lead)', ['Aqueduct', 'Viaduct', 'Conduct', 'Deduct']],
    ['Words After "DOUBLE"', ['Agent', 'Helix', 'Take', 'Standard']],
  ], 'Think of clever meanings of "hands" — in timekeeping, card games, farms, and fruit!'),
  mkBoard('wg4-21', 4, [
    ['Things That Can Be "Drawn"', ['Curtain', 'Conclusion', 'Sword', 'Portrait']],
    ['Prefixes Meaning "Not/Against"', ['Anti', 'Contra', 'Non', 'Dis']],
    ['Musical Intervals', ['Unison', 'Third', 'Fifth', 'Octave']],
    ['Words Before "HOUSE"', ['Power', 'Green', 'Clear', 'Ware']],
  ], 'Test the verb "draw" — 4 very different things on this board can all be drawn!'),
  mkBoard('wg4-22', 4, [
    ['Words Ending in Silent "N"', ['Autumn', 'Column', 'Hymn', 'Solemn']],
    ['Latin Root "SECT" (Cut)', ['Bisect', 'Dissect', 'Intersect', 'Transect']],
    ['Parts of a Computer CPU', ['Cache', 'Register', 'Clock', 'Core']],
    ['Words After "BLIND"', ['Spot', 'Fold', 'Side', 'Alley']],
  ], 'Pronounce the endings carefully — 4 words end with a silent N right after M!'),
  mkBoard('wg4-23', 4, [
    ['Things With a "Current"', ['River', 'Ocean', 'Wire', 'Jet Stream']],
    ['Greek Root "CRACY" (Rule)', ['Democracy', 'Autocracy', 'Aristocracy', 'Bureaucracy']],
    ['Words Before "LIGHT"', ['Lime', 'Flood', 'Spot', 'High']],
    ['Famous Constellations', ['Pegasus', 'Lyra', 'Scorpius', 'Andromeda']],
  ], 'Water, electricity, and high-altitude wind streams all flow as currents!'),
  mkBoard('wg4-24', 4, [
    ['Words Hiding "TEN" Inside', ['Listen', 'Often', 'Sentence', 'Glisten']],
    ['Latin Root "PEL / PULS" (Push)', ['Compel', 'Repel', 'Propel', 'Impulse']],
    ['Statistical Measures', ['Mean', 'Median', 'Mode', 'Range']],
    ['Words After "IRON"', ['Clad', 'Curtain', 'Lung', 'Will']],
  ], 'Scan inside each word — 4 of them hide the number "TEN" in their spelling!'),
  mkBoard('wg4-25', 4, [
    ['Things With a "Bed"', ['River', 'Oyster', 'Garden', 'Truck']],
    ['Greek Root "NYM" (Name)', ['Synonym', 'Antonym', 'Pseudonym', 'Acronym']],
    ['Chemistry & Atomic Terms', ['Covalent', 'Ionic', 'Catalyst', 'Isotope']],
    ['Words Before "BACK"', ['Feed', 'Flash', 'Draw', 'Set']],
  ], 'Look for a shared metaphor — 4 different things on this board pair with the word "bed"!'),
  mkBoard('wg4-26', 4, [
    ['Homophones of Letters', ['Sea', 'Bee', 'Eye', 'Queue']],
    ['Latin Root "CEDE / CESS" (Go/Yield)', ['Recede', 'Concede', 'Precede', 'Success']],
    ['Economics Concepts', ['Inflation', 'Scarcity', 'Tariff', 'Monopoly']],
    ['Words After "GROUND"', ['Work', 'Hog', 'Breaking', 'Zero']],
  ], 'Say the short words aloud — 4 of them sound exactly like single letters of the alphabet!'),
  mkBoard('wg4-27', 4, [
    ['Things With a "Tail"', ['Comet', 'Coin', 'Kite', 'Airplane']],
    ['Words Starting With a Solfège Note', ['Dovetail', 'Remedy', 'Mitten', 'Falcon']],
    ['Latin Root "GRESS" (Step)', ['Progress', 'Regress', 'Digress', 'Congress']],
    ['Regions of the Brain', ['Cortex', 'Cerebellum', 'Hippocampus', 'Amygdala']],
  ], 'Check the opening syllable of each word — 4 of them start with a musical solfège note (Do, Re, Mi, Fa)!'),
  mkBoard('wg4-28', 4, [
    ['Words Before "BOARD"', ['Clip', 'Dash', 'Spring', 'Sound']],
    ['Greek Root "CENTR" (Center)', ['Heliocentric', 'Geocentric', 'Concentric', 'Eccentric']],
    ['Civic & Legal Documents', ['Charter', 'Treaty', 'Constitution', 'Statute']],
    ['Things That Have "Rings"', ['Boxing', 'Tree', 'Onion', 'Saturn']],
  ], 'Group ___BOARD words, CENTR- (center) words, civic documents, and ringed things!'),
  mkBoard('wg4-29', 4, [
    ['Words With Silent "H"', ['Rhythm', 'Ghost', 'Honest', 'Echo']],
    ['Latin Root "CLUDE" (Shut/Close)', ['Exclude', 'Include', 'Preclude', 'Seclude']],
    ['Famous Straits & Canals', ['Gibraltar', 'Panama', 'Suez', 'Bering']],
    ['Words After "SHORT"', ['Circuit', 'Cut', 'Hand', 'Sight']],
  ], 'Pronounce each word carefully — 4 of them contain a completely silent letter H!'),
  mkBoard('wg4-30', 4, [
    ['Things That Can Be "Struck"', ['Match', 'Chord', 'Deal', 'Lightning']],
    ['Greek Root "-LOGY" (Study Of)', ['Etymology', 'Chronology', 'Archaeology', 'Meteorology']],
    ['Poetic Forms', ['Sonnet', 'Elegy', 'Ballad', 'Villanelle']],
    ['Words Before "CAST"', ['Broad', 'Fore', 'Out', 'Pod']],
  ], 'Test the verb "strike" — 4 very different things on this board can all be struck!'),
  mkBoard('wg4-31', 4, [
    ['Words Hiding an Animal Inside', ['Catalog', 'Scowl', 'Pantry', 'Rampage']],
    ['Latin Root "STRUCT" (Build)', ['Construct', 'Obstruct', 'Instruct', 'Infrastructure']],
    ['Renaissance Pioneers', ['Da Vinci', 'Michelangelo', 'Copernicus', 'Gutenberg']],
    ['Words After "HIGH"', ['Light', 'Tide', 'Way', 'Tech']],
  ], 'Scan inside the spelling of each word — 4 of them hide a 3-letter animal!'),
  mkBoard('wg4-32', 4, [
    ['Words Before "STREAM"', ['Main', 'Slip', 'Gulf', 'Down']],
    ['Latin Root "FER" (Carry/Bear)', ['Infer', 'Transfer', 'Conifer', 'Aquifer']],
    ['Logical Fallacies', ['Strawman', 'Ad Hominem', 'Red Herring', 'Slippery Slope']],
    ['Things With a "Lens"', ['Telescope', 'Eyeball', 'Camera', 'Microscope']],
  ], 'Spot ___STREAM compounds, FER (carry) words, debate fallacies, and optical lenses!'),
];

export const ALL_WORD_GROUP_BANKS = {
  1: TIER1_BOARDS,
  2: TIER2_BOARDS,
  3: TIER3_BOARDS,
  4: TIER4_BOARDS,
};

function pickTwoBoardsForTier(tier, recentSigs, profile = null, skill = null, todayKey = getTodayKey()) {
  const bank = ALL_WORD_GROUP_BANKS[tier] || TIER4_BOARDS;
  const subStage = skill?.subStage || 1;
  const isRescue = Boolean(skill?.isRescue);
  const recentSet = new Set(recentSigs);

  const pickFrom = (subset, excludeId = null) => {
    const excludeSet = excludeId ? new Set([excludeId]) : new Set();
    const allowed = subset.filter((b) => b.id !== excludeId);
    const fresh = allowed.filter((b) => !recentSet.has(b.id));
    if (profile && allowed.length > 0) {
      const wh = profile.wordHistory || {};
      // Only resurface Box-1 boards once their +1d spaced dueDay has arrived and they were not just dealt
      const dueOverdue = allowed.filter((b) => {
        const rec = wh[`wg:${b.id}`];
        return rec && rec.box <= 1 && rec.dueDay && rec.dueDay <= todayKey && !recentSet.has(b.id);
      });
      if (dueOverdue.length > 0) {
        return selectSpacedWords(dueOverdue, profile, 1, (b) => `wg:${b.id}`, todayKey, recentSigs)[0] || dueOverdue[0];
      }
      const pool = fresh.length > 0 ? fresh : allowed;
      return selectSpacedWords(pool, profile, 1, (b) => `wg:${b.id}`, todayKey, recentSigs)[0] || pool[0];
    }
    return pickFreshFromPool(allowed, (b) => b.id, recentSigs, excludeSet, 1)[0] || subset[0];
  };

  if (tier === 1) {
    const small = bank.filter((b) => b.groups.length === 2);
    const big = bank.filter((b) => b.groups.length === 3);
    const b1 = pickFrom(subStage >= 3 && !isRescue ? big : small);
    const b2 = pickFrom(isRescue ? small : big, b1.id);
    return [b1, b2];
  }
  if (tier === 2) {
    const small = bank.filter((b) => b.groupSize === 3);
    const big = bank.filter((b) => b.groupSize === 4);
    const b1 = pickFrom(subStage >= 3 && !isRescue ? big : small);
    const b2 = pickFrom(isRescue ? small : big, b1.id);
    return [b1, b2];
  }
  if (tier === 3) {
    const small = bank.filter((b) => b.groups.length === 3);
    const big = bank.filter((b) => b.groups.length === 4);
    const b1 = pickFrom(subStage >= 3 && !isRescue ? big : small);
    const b2 = pickFrom(isRescue ? small : big, b1.id);
    return [b1, b2];
  }
  // Tier 4: 2 distinct full 4×4 lateral-thinking boards
  const b1 = pickFrom(bank);
  const b2 = pickFrom(bank, b1.id);
  return [b1, b2];
}

export function generateSession(tier = 1, profile = null, skill = null, todayKey = getTodayKey()) {
  const scopeKey = `word-groups:${tier}`;
  const recentSigs = getRecentPuzzleSigs(profile, scopeKey);
  const picked = pickTwoBoardsForTier(tier, recentSigs, profile, skill, todayKey);

  recordRecentPuzzleSigs(
    profile,
    scopeKey,
    picked.map((b) => b.id),
    28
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
    const sampleGroup = board.groups[board.groups.length - 1];
    return {
      kind: 'word-groups',
      subkind: `wg-${board.groups.length}x${board.groupSize}`,
      tier,
      id: board.id,
      wordKey: `wg:${board.id}`,
      signature: board.id,
      groupSize: board.groupSize,
      groups: board.groups,
      tiles,
      prompt: `Find ${board.groups.length} groups of ${board.groupSize}!`,
      speakPrompt: `Tap ${board.groupSize} words that belong together in the same group, then press Check!`,
      strategyTip: board.tip,
      teachBack: `Quiz someone at dinner: what hidden link connects ${sampleGroup.words.join(', ')}? (Answer: ${sampleGroup.title}!)`,
    };
  });
}

export function renderRound(container, round, callbacks) {
  let solved = false;
  let isAnimating = false;
  let disposed = false;
  let wrongGuesses = 0;
  let remainingTiles = round.tiles.slice();
  const selectedWords = new Set();
  const triedCombos = new Set();
  const tileMap = new Map();
  const pendingTimers = new Set();

  const prefersReducedMotion = () =>
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);

  function schedule(fn, ms) {
    const id = setTimeout(() => {
      pendingTimers.delete(id);
      if (!disposed) fn();
    }, ms);
    pendingTimers.add(id);
    return id;
  }

  if (callbacks.registerCleanup) {
    callbacks.registerCleanup(() => {
      disposed = true;
      pendingTimers.forEach(clearTimeout);
      pendingTimers.clear();
    });
  }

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
  submitBtn.textContent = `Check (0/${round.groupSize})`;

  const shuffleBtn = document.createElement('button');
  shuffleBtn.type = 'button';
  shuffleBtn.className = 'btn btn-secondary';
  shuffleBtn.id = 'wg-shuffle-btn';
  shuffleBtn.textContent = 'Shuffle';

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'btn btn-secondary';
  clearBtn.id = 'wg-clear-btn';
  clearBtn.textContent = 'Clear';

  controls.appendChild(submitBtn);
  controls.appendChild(shuffleBtn);
  controls.appendChild(clearBtn);
  wrap.appendChild(controls);

  function stripEmojiForSpeech(w) {
    return w.replace(/^[^\w]+/, '').trim();
  }

  function syncControls() {
    controls.hidden = solved;
    const locked = solved || isAnimating;
    submitBtn.disabled = locked || selectedWords.size !== round.groupSize;
    submitBtn.textContent = `Check (${selectedWords.size}/${round.groupSize})`;
    shuffleBtn.disabled = locked || remainingTiles.length <= 1;
    clearBtn.disabled = locked || selectedWords.size === 0;
  }

  function syncTileSelection(word) {
    const btn = tileMap.get(word);
    if (!btn) return;
    const isSel = selectedWords.has(word);
    btn.classList.toggle('is-selected', isSel);
    btn.setAttribute('aria-pressed', String(isSel));
  }

  // FLIP animation helper using Web Animations API (keeps CSS hover/selected transforms intact)
  function flipElements(elements, mutateDom, opts = {}) {
    const {
      duration = 320,
      stagger = 0,
      liftY = 0,
      midScale = 1,
      tiltDeg = 0,
      prioritySet = null,
    } = opts;

    const activeEls = elements.filter((el) => el && el.isConnected);
    activeEls.forEach((el) => {
      el.getAnimations?.().forEach((anim) => anim.cancel());
    });

    const firstRects = new Map();
    activeEls.forEach((el) => {
      firstRects.set(el, el.getBoundingClientRect());
    });

    mutateDom();

    if (prefersReducedMotion()) return 0;

    let maxEnd = 0;
    let moveOrder = 0;
    activeEls.forEach((el) => {
      if (!el.isConnected || typeof el.animate !== 'function') return;
      const first = firstRects.get(el);
      if (!first) return;
      const last = el.getBoundingClientRect();
      const dx = first.left - last.left;
      const dy = first.top - last.top;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;

      const isPriority = prioritySet ? prioritySet.has(el) : false;
      const delay = stagger > 0 ? Math.min(moveOrder * stagger, 72) : 0;
      moveOrder += 1;

      const baseY = el.classList.contains('is-selected') ? -2 : 0;
      const midX = dx * 0.48;
      const midY = dy * 0.48 + baseY - (isPriority ? Math.max(liftY, 8) : liftY);
      const scaleMid = isPriority ? Math.max(midScale, 1.05) : midScale;
      const tilt = tiltDeg ? (moveOrder % 2 === 0 ? tiltDeg : -tiltDeg) : 0;

      el.style.zIndex = isPriority ? '5' : '2';

      const keyframes = [
        { transform: `translate3d(${dx}px, ${dy + baseY}px, 0) scale(1) rotate(0deg)` },
        {
          transform: `translate3d(${midX}px, ${midY}px, 0) scale(${scaleMid}) rotate(${tilt}deg)`,
          offset: 0.48,
        },
        { transform: `translate3d(0, ${baseY}px, 0) scale(1) rotate(0deg)` },
      ];

      const anim = el.animate(keyframes, {
        duration,
        delay,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'backwards',
      });
      const clearZ = () => {
        el.style.zIndex = '';
      };
      anim.onfinish = clearZ;
      anim.oncancel = clearZ;

      maxEnd = Math.max(maxEnd, duration + delay);
    });

    return maxEnd;
  }

  function appendSolvedBanner(group) {
    const banner = document.createElement('div');
    banner.className = `wg-banner band-${group.band % 4} is-entering`;
    banner.dataset.band = String(group.band % 4);
    banner.innerHTML = `
      <div class="wg-banner-title">${group.title}</div>
      <div class="wg-banner-words">${group.words.join(' · ')}</div>
    `;
    banner.addEventListener(
      'animationend',
      () => banner.classList.remove('is-entering'),
      { once: true }
    );
    // Safety fallback if animationend doesn't fire (e.g., reduced motion)
    schedule(() => banner.classList.remove('is-entering'), 460);
    solvedHost.appendChild(banner);
    return banner;
  }

  // Create persistent tile DOM nodes ONCE so selections & banners never flicker
  remainingTiles.forEach((tile) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    const maxTokLen = Math.max(...tile.word.split(/\s+/).map((tok) => tok.length));
    const lenClass = maxTokLen >= 13 ? 'is-xl-word' : maxTokLen >= 10 ? 'is-long-word' : '';
    btn.className = `wg-tile ${round.tier === 1 ? 'tier1-tile' : ''} ${lenClass}`.trim();
    btn.dataset.word = tile.word;
    btn.setAttribute('aria-pressed', 'false');
    btn.textContent = tile.word;

    btn.addEventListener('click', () => {
      if (solved || isAnimating) return;
      if (selectedWords.has(tile.word)) {
        callbacks.playClick();
        selectedWords.delete(tile.word);
      } else if (selectedWords.size < round.groupSize) {
        callbacks.playClick();
        selectedWords.add(tile.word);
        if (callbacks.profile?.readAloud) {
          speakText(stripEmojiForSpeech(tile.word));
        }
      } else {
        return;
      }
      syncTileSelection(tile.word);
      syncControls();
    });

    tileMap.set(tile.word, btn);
    gridEl.appendChild(btn);
  });

  function collectMatchedGroup(gIdx) {
    const group = round.groups[gIdx];
    const bandClass = `band-${group.band % 4}`;
    const isFinalGroup = remainingTiles.length === round.groupSize;

    isAnimating = true;
    selectedWords.clear();
    callbacks.clearFeedback?.();
    syncControls();

    // Order matched tiles by their current visual position in the grid
    const matchedTiles = remainingTiles.filter((t) => t.groupIdx === gIdx);
    const matchedEls = matchedTiles.map((t) => tileMap.get(t.word)).filter(Boolean);
    const matchedElSet = new Set(matchedEls);
    const reduced = prefersReducedMotion();

    // Gentle celebratory audio chime right as the group locks in
    if (isFinalGroup) {
      playSwitch();
    } else {
      playCorrect();
    }

    // Beat 1: Sequential wave hop + warm band-color lock-in across the matched tiles
    const hopStagger = reduced ? 0 : 48;
    matchedEls.forEach((el, idx) => {
      schedule(() => {
        el.classList.remove('is-selected', 'is-wrong-shake');
        el.classList.add('is-matched', bandClass, 'is-hop');
        el.setAttribute('aria-pressed', 'false');
      }, idx * hopStagger);
    });

    const beat1DoneMs = reduced ? 90 : (matchedEls.length - 1) * hopStagger + 310;

    // Beat 2: Gather matched tiles smoothly into Row 1 (pairwise swap with Row 1 unmatched tiles)
    schedule(() => {
      const topRowUnmatchedIdxs = [];
      for (let i = 0; i < round.groupSize && i < remainingTiles.length; i++) {
        if (remainingTiles[i].groupIdx !== gIdx) topRowUnmatchedIdxs.push(i);
      }
      const lowerMatchedIdxs = [];
      for (let i = round.groupSize; i < remainingTiles.length; i++) {
        if (remainingTiles[i].groupIdx === gIdx) lowerMatchedIdxs.push(i);
      }

      let gatherMs = 0;
      if (lowerMatchedIdxs.length > 0 && topRowUnmatchedIdxs.length === lowerMatchedIdxs.length) {
        const swapped = remainingTiles.slice();
        for (let k = 0; k < lowerMatchedIdxs.length; k++) {
          const a = topRowUnmatchedIdxs[k];
          const b = lowerMatchedIdxs[k];
          [swapped[a], swapped[b]] = [swapped[b], swapped[a]];
        }
        const allEls = remainingTiles.map((t) => tileMap.get(t.word));
        gatherMs = flipElements(
          allEls,
          () => {
            remainingTiles = swapped;
            remainingTiles.forEach((t) => {
              const el = tileMap.get(t.word);
              if (el) gridEl.appendChild(el);
            });
          },
          {
            duration: 310,
            liftY: 4,
            midScale: 1.02,
            prioritySet: matchedElSet,
          }
        );
      }

      // Beat 3: Fuse Row 1 seamlessly into the newly revealed category banner & settle remaining grid
      const beat3Delay = gatherMs > 0 ? gatherMs + 45 : (reduced ? 30 : 80);
      schedule(() => {
        const nextRemaining = remainingTiles.filter((t) => t.groupIdx !== gIdx);
        const stayingEls = nextRemaining.map((t) => tileMap.get(t.word)).filter(Boolean);

        flipElements(
          stayingEls,
          () => {
            matchedTiles.forEach((t) => {
              const el = tileMap.get(t.word);
              if (el) el.remove();
              tileMap.delete(t.word);
            });
            remainingTiles = nextRemaining;
            appendSolvedBanner(group);
            gridEl.hidden = remainingTiles.length === 0;
          },
          {
            duration: 240,
            liftY: 0,
            midScale: 1,
          }
        );

        if (remainingTiles.length === 0) {
          solved = true;
          syncControls();
          // Let the final category banner finish unfolding before announcing victory
          schedule(() => {
            isAnimating = false;
            // Forgiving calm studio policy: 1 exploratory "one away!" slip on 4-group boards stays clean!
            const allowedSlips = round.groups.length >= 4 ? 1 : 0;
            const isClean = wrongGuesses <= allowedSlips;
            if (callbacks.profile && round.wordKey) {
              recordWordAttempt(callbacks.profile, round.wordKey, isClean, undefined, { constructed: true });
            }
            const quality =
              wrongGuesses === 0
                ? 1.0
                : isClean
                  ? 0.88
                  : Math.max(0.4, Number((0.78 - wrongGuesses * 0.12).toFixed(2)));
            callbacks.onCorrect(
              isClean,
              `All ${round.groups.length} groups found!`,
              {
                quality,
                subtype: round.subkind,
                teachBack: round.teachBack,
              }
            );
          }, reduced ? 80 : 350);
        } else {
          // Wait briefly for the banner unfurl to settle, then let the player keep collecting
          schedule(() => {
            isAnimating = false;
            syncControls();
          }, reduced ? 40 : 210);
        }
      }, beat3Delay);
    }, beat1DoneMs);
  }

  submitBtn.addEventListener('click', () => {
    if (solved || isAnimating || selectedWords.size !== round.groupSize) return;
    const pickedTiles = remainingTiles.filter((t) => selectedWords.has(t.word));
    const comboKey = pickedTiles
      .map((t) => t.word)
      .sort()
      .join('||');
    const countsByGroup = {};
    for (const t of pickedTiles) {
      countsByGroup[t.groupIdx] = (countsByGroup[t.groupIdx] || 0) + 1;
    }

    const matchedEntry = Object.entries(countsByGroup).find(
      ([, cnt]) => cnt === round.groupSize
    );

    if (matchedEntry) {
      collectMatchedGroup(Number(matchedEntry[0]));
      return;
    }

    if (triedCombos.has(comboKey)) {
      callbacks.onRetry('Already tried those — swap at least 1 word!', { skipCooldown: true });
      return;
    }
    triedCombos.add(comboKey);

    wrongGuesses += 1;
    const maxOverlap = Math.max(...Object.values(countsByGroup));
    const isOneAway = maxOverlap === round.groupSize - 1;

    // Shake only the selected tiles so it's unmistakable which group missed
    pickedTiles.forEach((t) => {
      const el = tileMap.get(t.word);
      if (!el) return;
      el.classList.remove('is-wrong-shake');
      void el.offsetWidth;
      el.classList.add('is-wrong-shake');
      schedule(() => el.classList.remove('is-wrong-shake'), 340);
    });

    const retryMsg = isOneAway
      ? 'One away! Swap just 1 word.'
      : round.groupSize === 4 && maxOverlap === 2
        ? '2 match, 2 don’t — spot the stronger link!'
        : 'Different groups — try shuffling!';
    callbacks.onRetry(retryMsg);
  });

  shuffleBtn.addEventListener('click', () => {
    if (solved || isAnimating || remainingTiles.length <= 1) return;
    callbacks.playClick();

    // Ensure shuffle produces a visible permutation change
    const prevOrder = remainingTiles.map((t) => t.word);
    let nextOrder = shuffle(remainingTiles);
    for (let attempt = 0; attempt < 5; attempt++) {
      if (nextOrder.some((t, i) => t.word !== prevOrder[i])) break;
      nextOrder = shuffle(remainingTiles);
    }

    const els = remainingTiles.map((t) => tileMap.get(t.word)).filter(Boolean);
    flipElements(
      els,
      () => {
        remainingTiles = nextOrder;
        remainingTiles.forEach((t) => {
          const el = tileMap.get(t.word);
          if (el) gridEl.appendChild(el);
        });
      },
      {
        duration: 360,
        stagger: 12,
        liftY: 7,
        midScale: 1.035,
        tiltDeg: 1.6,
      }
    );
  });

  clearBtn.addEventListener('click', () => {
    if (solved || isAnimating || selectedWords.size === 0) return;
    callbacks.playClick();
    const prevSelected = Array.from(selectedWords);
    selectedWords.clear();
    prevSelected.forEach(syncTileSelection);
    syncControls();
  });

  syncControls();
  container.appendChild(wrap);
}

