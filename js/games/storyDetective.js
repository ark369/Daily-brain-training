/**
 * Story Detective (WordCraft Pillar — Contextual Reading Cloze, Grammar & Micro-Mystery Inference)
 * 32 original micro-stories per tier (128 total!) wired to persistent spaced-retrieval mastery:
 * - Tier 1 (Sprout): Playful 1–2 sentence read-aloud picture stories.
 * - Tier 2 (Explorer): 2-sentence adventure stories (context clues, verb tense, homophones).
 * - Tier 3 (Challenger): 2–3 sentence micro-mysteries & science vignettes (connectives & inference).
 * - Tier 4 (Trailblazer): Science/history/logic micro-passages (academic transitions & tone inference).
 */

import { shuffle } from './utils.js';
import { speakText } from '../audio.js';
import { UI_ICONS } from '../avatars.js';
import {
  selectSpacedWords,
  recordWordAttempt,
  getRecentPuzzleSigs,
  recordRecentPuzzleSigs,
  pickFreshFromPool,
  getTodayKey,
  getDueTransferRoots,
  markRootTransferred,
} from '../storage.js';

export const meta = {
  id: 'story-detective',
  title: 'Story Detective',
  pillar: 'wordcraft',
  pillarLabel: 'WordCraft',
  shortDesc: 'Read mini-stories and snap the missing clue word!',
  scienceNote: 'Contextual cloze & inference directly strengthen reading comprehension across K–6.',
  timed: false,
};

const mStory = (id, title, before, after, answer, distractors, tip) => ({
  id,
  title,
  before,
  after,
  answer,
  options: [answer, ...distractors],
  tip,
});

// Tier 1 (Sprout, Ages 5–6): 32 warm, decodable read-aloud micro-stories
const TIER1_STORIES = [
  mStory('s1-01', 'Rainy Walk', 'Dark clouds rolled in and raindrops began to fall. Mia opened her bright red ', ' to stay dry.', 'umbrella', ['pillow', 'spoon', 'bicycle'], 'An umbrella keeps rain off your head!'),
  mStory('s1-02', 'Sleepy Bear', 'Winter snow covered the forest floor. Little Bear curled up in his cozy cave for a long ', '.', 'nap', ['race', 'splash', 'jump'], 'Curling up in a cozy cave means it is time for a nap!'),
  mStory('s1-03', 'Garden Helper', 'The flower pots looked dry and thirsty. Leo filled the green watering can with cool ', '.', 'water', ['sand', 'buttons', 'crayons'], 'Plants drink cool water to grow tall!'),
  mStory('s1-04', 'Snowy Hands', 'Snowflakes fell on Ben’s hands while he built a snowman. One hand felt freezing because he lost his ', '.', 'mitten', ['hat', 'boot', 'scarf'], 'Mittens keep hands warm in the snow!'),
  mStory('s1-05', 'Bakery Smell', 'A sweet warm smell floated out of the kitchen oven. Mom pulled out a tray of chocolate chip ', '.', 'cookies', ['rocks', 'boots', 'pencils'], 'Sweet treats baked on an oven tray are cookies!'),
  mStory('s1-06', 'Tall Reach', 'The red apple hung on the very highest branch. Giraffe stretched out his long ', ' to take a bite.', 'neck', ['tail', 'shoe', 'wing'], 'A giraffe uses its long neck to reach high branches!'),
  mStory('s1-07', 'Pond Splash', 'Green Frog sat on a wide lily pad and spotted a buzzing fly. He gave a giant ', ' into the air!', 'leap', ['whisper', 'yawn', 'nap'], 'Frogs leap high to catch flies!'),
  mStory('s1-08', 'Dark Tent', 'The stars came out and it got dark inside the camping tent. Zoe clicked on her bright ', '.', 'flashlight', ['broom', 'plate', 'comb'], 'A flashlight shines light in the dark!'),
  mStory('s1-09', 'Maple Breakfast', 'After eating pancakes with lots of maple syrup, Sam’s fingers felt very ', '.', 'sticky', ['sleepy', 'windy', 'loud'], 'Sweet syrup makes fingers sticky!'),
  mStory('s1-10', 'Sunny Beach', 'Waves rolled onto the warm sand. Eli used his plastic shovel and bucket to build a sand ', '.', 'castle', ['cloud', 'bicycle', 'chair'], 'Buckets and shovels build sand castles at the beach!'),
  mStory('s1-11', 'Quiet Library', 'Everyone in the library was reading books. Ava spoke in a soft ', ' so she would not disturb anyone.', 'whisper', ['shout', 'roar', 'drum'], 'A whisper is the quietest voice for a library!'),
  mStory('s1-12', 'Splashy Sidewalk', 'After the storm, huge puddles covered the sidewalk. Kai put on his yellow rubber ', ' to splash!', 'boots', ['mittens', 'glasses', 'scarves'], 'Rubber boots keep feet dry in puddles!'),
  mStory('s1-13', 'Bird Song', 'Early in the morning, Robin sat on a twig outside the window and began to ', ' a cheerful tune.', 'sing', ['dig', 'swim', 'drive'], 'Birds sing cheerful songs in the morning!'),
  mStory('s1-14', 'Birthday Wish', 'Five glowing candles sat on top of the frosted cake. Maya took a deep breath to ', ' them out!', 'blow', ['paint', 'fold', 'carry'], 'You blow out candles to make a birthday wish!'),
  mStory('s1-15', 'Happy Puppy', 'As soon as Dad walked through the front door, Puppy ran over and wagged his ', ' back and forth.', 'tail', ['book', 'cup', 'hat'], 'Happy puppies wag their tails!'),
  mStory('s1-16', 'Snowy Hill', 'The hill at the park was covered in smooth white snow. Nora zoomed down fast on her red ', '.', 'sled', ['boat', 'lamp', 'bed'], 'A sled zooms down a snowy hill!'),
  mStory('s1-17', 'Hungry Squirrel', 'Autumn leaves fell around the oak tree. Busy Squirrel gathered a big pile of crunchy ', ' for winter.', 'acorns', ['pillows', 'trucks', 'marbles'], 'Squirrels collect acorns from oak trees!'),
  mStory('s1-18', 'Paper Boat', 'Toby folded a crisp piece of paper into a little boat and floated it in the ', '.', 'bathtub', ['closet', 'oven', 'pocket'], 'A boat needs water, like a bathtub!'),
  mStory('s1-19', 'Crunchy Snack', 'Rabbit twitched his nose in the garden and nibbled a bright orange ', '.', 'carrot', ['cloud', 'blanket', 'bell'], 'Rabbits love crunchy orange carrots!'),
  mStory('s1-20', 'Paint Mess', 'Lila dipped her brush into yellow and blue paint. When she mixed them on paper, they turned ', '!', 'green', ['pink', 'black', 'loud'], 'Yellow plus blue makes green!'),
  mStory('s1-21', 'Night Sky', 'The sun went down behind the hills. One by one, tiny twinkling ', ' appeared in the dark sky.', 'stars', ['apples', 'boats', 'chairs'], 'Stars twinkle in the dark night sky!'),
  mStory('s1-22', 'Rubber Toy', 'Omar dropped the rubber ball on the sidewalk and watched it ', ' right back up to his hands.', 'bounce', ['melt', 'sleep', 'cook'], 'Rubber balls bounce right back up!'),
  mStory('s1-23', 'Cold Treat', 'On a hot July afternoon, the ice cream cone began to ', ' down Leo’s hand.', 'melt', ['freeze', 'fly', 'bark'], 'Hot weather makes ice cream melt!'),
  mStory('s1-24', 'Cozy Cat', 'When Clara gently petted her orange kitten, it closed its eyes and began to ', ' softly.', 'purr', ['moo', 'quack', 'roar'], 'Happy cats purr when petted!'),
  mStory('s1-25', 'Windy Park', 'A strong breeze blew across the grassy park. Max ran forward and his colorful ', ' soared high!', 'kite', ['rock', 'shoe', 'desk'], 'Wind lifts a kite high into the sky!'),
  mStory('s1-26', 'Bedtime Book', 'Pajamas were on and teeth were brushed. Dad turned on the lamp to read a bedtime ', '.', 'story', ['hammer', 'puddle', 'wagon'], 'Reading a bedtime story comes right after brushing teeth!'),
  mStory('s1-27', 'Fast Turtle', 'Hare ran super fast down the path, while little Turtle walked along very ', '.', 'slowly', ['loudly', 'brightly', 'sharply'], 'Turtles move slowly!'),
  mStory('s1-28', 'Silly Clown', 'At the circus, the clown balanced three rubber ducks on his nose and made the whole crowd ', '.', 'laugh', ['nap', 'freeze', 'hide'], 'Funny circus tricks make people laugh!'),
  mStory('s1-29', 'Busy Bee', 'Yellow Bee buzzed from blossom to blossom collecting sweet nectar to make golden ', '.', 'honey', ['snow', 'soup', 'paper'], 'Bees turn flower nectar into honey!'),
  mStory('s1-30', 'Almost Done', 'Only one tiny corner spot was empty on the table. Mia snapped in the last puzzle ', '!', 'piece', ['shoe', 'grape', 'leaf'], 'Puzzles are finished with the last puzzle piece!'),
  mStory('s1-31', 'Tall Tower', 'Ben stacked ten wooden blocks higher and higher until the wobbly tower began to ', '.', 'tumble', ['swim', 'bloom', 'sing'], 'A too-tall wobbly tower tumbles down!'),
  mStory('s1-32', 'Snow Day Mug', 'Coming inside with rosy cheeks from the snow, Zoe sipped a steaming mug of hot ', '.', 'cocoa', ['ice', 'sand', 'soap'], 'Steaming hot cocoa warms you up after playing in snow!'),
];

// Tier 2 (Explorer, Ages 7–8): 32 adventure micro-stories (context clues, grammar & homophones)
const TIER2_STORIES = [
  mStory('s2-01', 'Lighthouse Beam', 'Thick gray fog rolled across the rocky bay at dusk. The lighthouse keeper switched on the giant spinning lamp to ', ' ships safely home.', 'guide', ['hide', 'sink', 'ignore'], 'Lighthouses shine beams to guide ships safely around rocks!'),
  mStory('s2-02', 'Treehouse Plan', 'Before hammering a single board, Maya drew a neat ', ' of where the window and rope ladder would go.', 'sketch', ['sandwich', 'whisper', 'puddle'], 'A sketch is a quick plan drawing made before building!'),
  mStory('s2-03', 'Tide Pool Find', 'At low tide, Noah peered into a clear rock pool. A tiny purple sea star clung tightly to a smooth ', '.', 'boulder', ['cloud', 'bicycle', 'balloon'], 'Sea stars cling to rocky boulders in tide pools!'),
  mStory('s2-04', 'Yesterday’s Race', 'Every Tuesday Elena runs around the track. Yesterday she ', ' faster than she ever had before!', 'ran', ['runned', 'running', 'runs'], 'The past tense of run is RAN!'),
  mStory('s2-05', 'Camping Owl', 'Everyone zipped into their sleeping bags as night fell. Suddenly a soft "hoo-hoo" ', ' through the pine trees.', 'echoed', ['melted', 'folded', 'baked'], 'Sounds bounce and echo through quiet woods!'),
  mStory('s2-06', 'Paper Airplane', 'Leo folded the wings unevenly, so his paper glider spiraled straight down. He carefully ', ' the crease to make both sides match.', 'fixed', ['ate', 'slept', 'sailed'], 'Adjusting uneven wings fixes the glider’s flight!'),
  mStory('s2-07', 'Butterfly Secret', 'For two whole weeks the chrysalis hung quietly on the milkweed leaf. This morning a monarch finally ', '!', 'emerged', ['vanished', 'sank', 'barked'], 'Emerged means came out into view!'),
  mStory('s2-08', 'Bike Ride', 'Sam wanted to ride his bike, and his little sister wanted to come ', '.', 'too', ['two', 'to', 'toe'], 'TOO (with two O’s) means "also"!'),
  mStory('s2-09', 'Fossil Hunt', 'Brushing dust off a flat limestone slab, Clara gasped. Right in the rock was the crisp spiral ', ' of an ancient sea shell!', 'imprint', ['recipe', 'ticket', 'melody'], 'Fossils leave an imprint pressed into rock!'),
  mStory('s2-10', 'Brave Squirrel', 'The acorn sat on the thinnest tip of the swaying branch. Squirrel crept forward ', ' so he would not slip.', 'cautiously', ['loudly', 'sleepily', 'brightly'], 'Cautiously means moving carefully to stay safe!'),
  mStory('s2-11', 'Kitchen Chemistry', 'When Ava poured vinegar into the baking soda cup, foamy white bubbles immediately began to ', ' over the rim!', 'fizz', ['freeze', 'nap', 'whisper'], 'Baking soda + vinegar fizzes with gas bubbles!'),
  mStory('s2-12', 'Forgotten Umbrella', 'The morning sky was clear, so Ben left his raincoat home. By afternoon, dark storm clouds made him ', ' his choice.', 'regret', ['celebrate', 'invent', 'paint'], 'Regret means wishing you had made a different choice!'),
  mStory('s2-13', 'Library Mystery', 'Only the final chapter remained in the detective book. Eli flipped the page ', ' to find out who took the golden key!', 'eagerly', ['boredly', 'slowly', 'coldly'], 'Eagerly means excited and unable to wait!'),
  mStory('s2-14', 'Teamwork Win', 'The wooden log was way too heavy for one camper to lift alone. Together, all four kids ', ' it off the trail.', 'carried', ['forgot', 'whispered', 'dropped'], 'Working together lets a team carry something heavy!'),
  mStory('s2-15', 'Desert Cactus', 'Rain rarely falls in the blazing desert, yet a saguaro cactus survives because its thick stem ', ' water inside.', 'stores', ['spills', 'melts', 'throws'], 'Cacti store water inside their stems for dry months!'),
  mStory('s2-16', 'Wind Chimes', 'Whenever a gentle breeze blew across the porch, the silver tubes clinked together in a peaceful ', '.', 'melody', ['storm', 'shadow', 'ladder'], 'Wind chimes play a gentle musical melody!'),
  mStory('s2-17', 'Soccer Twins', 'The twin brothers packed ', ' soccer cleats and water bottles before heading to the field.', 'their', ['there', "they're", 'them'], 'THEIR shows ownership (the cleats belong to them)!'),
  mStory('s2-18', 'Giant Pumpkin', 'All summer long, Grandma watered and tended the garden vine. By October, the pumpkin had grown truly ', '!', 'enormous', ['invisible', 'silent', 'narrow'], 'A pumpkin growing all summer becomes enormous!'),
  mStory('s2-19', 'Night Telescope', 'Using the backyard telescope, Zoe spotted four tiny moons orbiting around ', ' Jupiter.', 'distant', ['nearby', 'noisy', 'wooden'], 'Jupiter is millions of miles away — distant!'),
  mStory('s2-20', 'Bridge Test', 'Max stacked heavy hardcover books onto his popsicle-stick bridge one by one. Even with six books, it stayed ', '!', 'sturdy', ['fragile', 'melted', 'sleepy'], 'Sturdy means strong enough to hold heavy weight!'),
  mStory('s2-21', 'Fishing Trip', 'Every summer Kai fishes at the lake; last July he ', ' three shiny trout in the same pond!', 'caught', ['catched', 'catching', 'catch'], 'The past tense of catch is CAUGHT!'),
  mStory('s2-22', 'Secret Map', 'Following the dotted line on the pirate map led right past the hollow oak tree to a buried wooden ', '.', 'chest', ['cloud', 'whisper', 'hour'], 'Treasure maps lead to a buried wooden chest!'),
  mStory('s2-23', 'Snowy Tracks', 'Fresh snow covered the backyard overnight. In the morning, tiny four-toed ', ' led straight to the bird feeder.', 'footprints', ['rainbows', 'echoes', 'blankets'], 'Animals leave footprints in fresh snow!'),
  mStory('s2-24', 'Patient Painter', 'Rushing made the watercolors bleed together. Taking a breath, Lila waited for the blue layer to ', ' before adding yellow stars.', 'dry', ['boil', 'bounce', 'shrink'], 'Letting watercolor dry prevents colors from bleeding!'),
  mStory('s2-25', 'Compass Trick', 'Even when we spun around in a circle on the hiking trail, the red needle of the compass kept pointing ', '.', 'north', ['purple', 'sweet', 'loud'], 'A magnetic compass needle always points north!'),
  mStory('s2-26', 'Busy Ant', 'Though the breadcrumb was twice its own size, the determined ant ', ' it all the way back to the anthill.', 'hauled', ['sang', 'dreamed', 'poured'], 'Hauled means pulled or carried something heavy!'),
  mStory('s2-27', 'Mirror Lake', 'There was not a single ripple of wind on the mountain lake. The water was so still it ', ' the snowy peaks like glass.', 'reflected', ['melted', 'folded', 'chased'], 'Still water reflects mountains like a mirror!'),
  mStory('s2-28', 'Loose Tooth', 'Every time Sam bit into a crisp apple, his front tooth wiggled a bit more. At dinner, it finally ', ' out!', 'popped', ['swam', 'grew', 'flew'], 'A loose baby tooth pops out!'),
  mStory('s2-29', 'Glowing Fireflies', 'As twilight darkened the meadow, dozens of tiny golden lights began to ', ' above the tall grass.', 'flicker', ['roar', 'sink', 'freeze'], 'Fireflies flicker on and off in the dusk!'),
  mStory('s2-30', 'Sharing Snacks', 'Nora noticed her friend had forgotten lunch. Without hesitating, she ', ' her turkey sandwich right in half.', 'split', ['hid', 'painted', 'forgot'], 'Splitting a sandwich in half is a kind way to share!'),
  mStory('s2-31', 'Magnifying Glass', 'Holding the glass lens close to the maple leaf, Toby could suddenly see hundreds of tiny ', ' running through it.', 'veins', ['wheels', 'clouds', 'bells'], 'Leaves have intricate veins carrying water!'),
  mStory('s2-32', 'Sunlit Greenhouse', 'Outside, frost coated the lawn. Inside the glass greenhouse, the air felt warm and ', ' for the tropical ferns.', 'humid', ['icy', 'brittle', 'loud'], 'Greenhouses stay warm and humid for plants!'),
];

// Tier 3 (Challenger, Ages 9–10): 32 micro-mysteries & science vignettes (connectives & inference)
const TIER3_STORIES = [
  mStory('s3-01', 'The Wet Doormat', 'The hallway window was locked tight, yet muddy pawprints led from the back porch to the kitchen. ', ', the dog must have slipped in when the back door opened!', 'Therefore', ['Although', 'Unless', 'Meanwhile'], '"Therefore" connects clues to a logical conclusion!'),
  mStory('s3-02', 'Solar Eclipse', 'At noon, the sky suddenly dimmed like twilight and crickets began to chirp. ', ' the Moon had moved directly in front of the Sun, daylight returned minutes later.', 'Although', ['Because', 'So', 'Finally'], '"Although" introduces a surprising contrast between two facts!'),
  mStory('s3-03', 'Hollow Log Clue', 'The hikers heard rapid tapping high up in the dead pine tree. Looking up with binoculars, they spotted a red-headed woodpecker ', ' for beetles beneath the bark.', 'foraging', ['hibernating', 'evaporating', 'orbiting'], 'Foraging means searching for wild food!'),
  mStory('s3-04', 'The Extra Step', 'Amina’s robot kept turning left whenever it hit a wall instead of stopping. She read every line of code carefully to ', ' the bug.', 'isolate', ['decorate', 'multiply', 'applaud'], 'Isolate means pinpointing the exact cause of a problem!'),
  mStory('s3-05', 'Rain Shadow', 'Moist ocean winds climb the western side of the mountain and drop heavy rain. ', ', the eastern valley on the far side stays dry and desert-like.', 'Consequently', ['Meanwhile', 'Otherwise', 'Instead'], '"Consequently" shows a direct cause-and-effect result!'),
  mStory('s3-06', 'Museum Mystery', 'The ancient clay bowl was missing its handle, yet faint paint lines remained around the rim. Archaeologists studied those marks to ', ' what the whole pattern once looked like.', 'reconstruct', ['erase', 'abandon', 'disguise'], 'Re- (again) + construct (build) = piece back together!'),
  mStory('s3-07', 'Deep Ocean Glow', 'Sunlight cannot reach two miles below the ocean surface. Many deep-sea creatures survive in total darkness by creating their own ', ' glow.', 'bioluminescent', ['transparent', 'magnetic', 'evaporated'], 'Bio (life) + lumen (light) = living light!'),
  mStory('s3-08', 'Bridge Tension', 'A triangle holds its shape firmly when pushed, ', ' a plain square frame easily leans sideways into a diamond.', 'whereas', ['because', 'therefore', 'after'], '"Whereas" highlights a crisp contrast between two shapes!'),
  mStory('s3-09', 'The Silent Violin', 'Everyone expected the tiny violin to sound weak in the giant concert hall. ', ', its clear notes floated all the way to the back balcony!', 'However', ['Therefore', 'Because', 'Similarly'], '"However" signals an unexpected twist!'),
  mStory('s3-10', 'Seed Travelers', 'Dandelion seeds have feathery white parachutes attached to them. This clever design helps the wind ', ' them miles away from the parent plant.', 'disperse', ['anchor', 'freeze', 'compress'], 'Disperse means scattering widely in different directions!'),
  mStory('s3-11', 'Clockwork Puzzle', 'Turning the small gear clockwise forced the bigger gear next to it to spin in the ', ' direction.', 'opposite', ['identical', 'vertical', 'random'], 'Meshed gears always turn in opposite directions!'),
  mStory('s3-12', 'Migrating Geese', 'Flying in a V-formation lets each goose ride the upward lift of air from the bird ahead. This smart teamwork helps the flock ', ' energy over thousands of miles.', 'conserve', ['waste', 'ignite', 'ignore'], 'Conserve means saving a resource carefully!'),
  mStory('s3-13', 'Ice Float', 'Most solids sink in their own liquid, yet ice cubes float right on top of water. That happens because water actually ', ' slightly when it freezes!', 'expands', ['shrinks', 'evaporates', 'dissolves'], 'Water expands as it freezes, making ice less dense so it floats!'),
  mStory('s3-14', 'Compass vs. Magnet', 'When Devon accidentally set a strong bar magnet right next to his compass, the needle swung wildly off course. The magnet had ', ' with Earth’s weaker magnetic pull.', 'interfered', ['cooperated', 'vanished', 'balanced'], 'Interfered means disrupting or getting in the way!'),
  mStory('s3-15', 'Patient Chess', 'Instead of grabbing the first pawn he saw, Marcus paused to look three moves ahead. His ', ' saved his queen from a sneaky trap.', 'foresight', ['haste', 'forgetfulness', 'noise'], 'Fore (before) + sight = looking ahead before acting!'),
  mStory('s3-16', 'Saltwater Experiment', 'The raw egg sank straight to the bottom of fresh tap water. After stirring in four spoonfuls of salt, the egg ', ' right up to the surface!', 'floated', ['vanished', 'hardened', 'cracked'], 'Salt makes water denser, boosting buoyancy so the egg floats!'),
  mStory('s3-17', 'Echo Canyon', 'Sound waves travel quickly through air, yet it still took two full seconds to hear our shout bounce back from the cliff. The canyon wall must have been quite ', '.', 'distant', ['hollow', 'narrow', 'silent'], 'A 2-second echo delay proves the cliff is far away!'),
  mStory('s3-18', 'Moonlit Shoreline', 'In the morning our beach towel sat far from the waves, yet by 3 PM water lapped at our shoes. The Moon’s gravity was pulling the ocean into high ', '.', 'tide', ['orbit', 'friction', 'altitude'], 'The Moon’s gravity drives daily ocean tides!'),
  mStory('s3-19', 'Fossil Leaves', 'Scientists discovered fossilized palm leaves buried in icy Antarctica. This surprising evidence proves Antarctica once had a much ', ' climate millions of years ago.', 'warmer', ['stormier', 'darker', 'drier'], 'Palm trees only thrive in warm climates!'),
  mStory('s3-20', 'Paper Bridge', 'A flat sheet of paper sagged under a single coin. Once Priya folded it back and forth like an accordion, the ridges made it strong enough to ', ' twenty coins!', 'support', ['dissolve', 'bend', 'scatter'], 'Corrugated folds dramatically increase load support!'),
  mStory('s3-21', 'Obsidian Mirror', 'When fiery lava cools almost instantly in cold air or water, crystals do not have time to form. The result is obsidian — a rock as smooth and shiny as dark ', '.', 'glass', ['sponge', 'chalk', 'cotton'], 'Rapidly cooled lava forms natural volcanic glass (obsidian)!'),
  mStory('s3-22', 'Secret Cipher', 'In the spy note, every letter had been shifted forward by one spot ("CAT" became "DBU"). Once Elena spotted the rule, she quickly ', ' the whole message.', 'decoded', ['erased', 'scrambled', 'invented'], 'Decoded means turning a secret code back into plain text!'),
  mStory('s3-23', 'Nocturnal Owls', 'Owls have fringed wing feathers that break up rushing air. This special design makes their flight almost completely ', ' as they glide through the dark.', 'silent', ['colorful', 'clumsy', 'heavy'], 'Fringed feathers muffle air noise for silent flight!'),
  mStory('s3-24', 'Rotting Log', 'A fallen oak log might look lifeless, yet mushrooms, moss, and beetles slowly break the wood down into rich soil. In a forest, even decay helps ', ' new life.', 'nourish', ['freeze', 'block', 'flatten'], 'Decomposers recycle nutrients that nourish new plants!'),
  mStory('s3-25', 'Scale Model', 'A real blue whale is nearly 100 feet long — way too huge for the classroom! So the students built a 1-to-20 scale ', ' that was 5 feet long.', 'replica', ['fossil', 'shadow', 'diagram'], 'A replica is a faithful scaled model of a real object!'),
  mStory('s3-26', 'Storm Barometer', 'Even before dark clouds appeared on the horizon, the captain noticed air pressure dropping fast on the gauge. He ordered the crew to ', ' the sails ahead of the storm.', 'secure', ['unfold', 'paint', 'ignore'], 'Dropping air pressure warns of storms, so crews secure sails!'),
  mStory('s3-27', 'Tree Rings', 'Counting the rings inside a fallen tree trunk tells its age. Extra-wide rings show years with plenty of rain, while super-thin rings reveal years of ', '.', 'drought', ['flooding', 'sunshine', 'wind'], 'Thin tree rings mean slow growth during dry drought years!'),
  mStory('s3-28', 'Prism Surprise', 'Plain white sunlight looks colorless at first glance. Passing a narrow beam through a glass prism ', ' it into every color of the rainbow!', 'splits', ['erases', 'darkens', 'freezes'], 'A prism bends each wavelength differently, splitting white light!'),
  mStory('s3-29', 'Chameleon Myth', 'Many people think chameleons only change color to hide. Scientists discovered they also shift hues to regulate body heat and ', ' their moods to other chameleons.', 'signal', ['forget', 'measure', 'hide'], 'Color shifts act as visual signals between chameleons!'),
  mStory('s3-30', 'Pendulum Rhythm', 'Adding a heavier marble to the string did not change how fast the pendulum swung back and forth. Only shortening the string made each swing noticeably ', '.', 'quicker', ['heavier', 'quieter', 'crooked'], 'A pendulum’s period depends on string length, not weight!'),
  mStory('s3-31', 'Beekeeper Dance', 'When a scout honeybee discovers a patch of clover, she performs a figure-eight waggle dance inside the hive. The angle of her dance ', ' the exact direction of the flowers!', 'communicates', ['conceals', 'cancels', 'forgets'], 'The waggle dance communicates distance and direction!'),
  mStory('s3-32', 'Arch Strength', 'Ancient Roman stone bridges still stand after two thousand years. Their curved arches push downward weight outward into thick stone pillars, making them remarkably ', '.', 'durable', ['delicate', 'temporary', 'hollow'], 'Durable means built to last a very long time!'),
];

// Tier 4 (Trailblazer, Ages 11+): 32 science, history & logic micro-passages (zero title spoilers, same-register choices!)
const TIER4_STORIES = [
  mStory('s4-01', 'July Ice Cream', 'Ice cream sales and sunburn cases both spike sharply in July. ', ', eating ice cream does not cause sunburn — hot summer weather drives both!', 'Nevertheless', ['Therefore', 'Consequently', 'Similarly'], '"Nevertheless" introduces a vital logical counterpoint!'),
  mStory('s4-02', 'Double-Blind Trial', 'When researchers know which volunteers received real medicine, subtle cues can skew observations. To preserve objectivity, trials keep both doctors and patients ', ' of group assignments.', 'uninformed', ['convinced', 'skeptical', 'partial'], 'Double-blind trials keep both sides uninformed to prevent unconscious bias!'),
  mStory('s4-03', 'Pollinator Ripple', 'When wild bee numbers dipped in the valley, apple yields fell sharply the very next autumn. The ecosystem proved far more ', ' than farmers had realized.', 'interdependent', ['autonomous', 'immutable', 'redundant'], 'Inter- (between) + dependent = species relying on one another!'),
  mStory('s4-04', 'Three Scripts in Stone', 'For centuries, Egyptian hieroglyphs remained unreadable. Because the Rosetta Stone carved the exact same royal decree in three scripts, scholars could finally ', ' the ancient symbols.', 'decipher', ['fabricate', 'obscure', 'amend'], 'Decipher means cracking an unknown writing system!'),
  mStory('s4-05', 'Adobe Walls', 'Thick earthen walls absorb intense desert heat all afternoon and release it slowly overnight. ', ', the rooms inside stay surprisingly cool by day and mild after sunset.', 'Consequently', ['Conversely', 'Nevertheless', 'Otherwise'], '"Consequently" links cause (thermal mass) to effect (stable indoor temp)!'),
  mStory('s4-06', 'The Sugar Tonic', 'Half the tired athletes reported feeling energized after drinking plain sugar water they believed was a recovery elixir. Expectation alone produced a measurable ', ' effect.', 'placebo', ['doppler', 'catalyst', 'kinetic'], 'The placebo effect happens when belief itself creates real perceived improvement!'),
  mStory('s4-07', 'Riverbank Revival', 'Reintroducing wolves to Yellowstone kept grazing elk moving away from riverbanks. Soon willows regrew, beavers returned, and rivers narrowed — proving wolves acted as a ', ' species.', 'keystone', ['invasive', 'dormant', 'nomadic'], 'A keystone species holds an entire ecosystem’s balance together!'),
  mStory('s4-08', 'Occam’s Razor', 'Two theories explained the flickering sensor readings: one required three rare coincidences, while the other blamed a single loose wire. Scientists tested the wire first because the simpler explanation was more ', '.', 'plausible', ['elaborate', 'obscure', 'arbitrary'], 'Plausible means reasonable and likely given the evidence!'),
  mStory('s4-09', 'Map Distortion', 'Flattening a round globe onto a rectangular map always stretches shapes near the poles. On a Mercator map, Greenland looks as huge as Africa, ', ' Africa is actually fourteen times larger!', 'whereas', ['therefore', 'because', 'moreover'], '"Whereas" highlights a stark factual contrast!'),
  mStory('s4-10', 'Hardy Microbes', 'If a patient stops taking antibiotics early, the toughest bacteria survive and multiply. Over decades, this evolutionary pressure makes once-routine infections harder to ', '.', 'eradicate', ['propagate', 'emulate', 'induce'], 'Eradicate means completely eliminating a disease or pest!'),
  mStory('s4-11', 'Movable Type', 'Before Gutenberg’s press, copying a single book by hand took months. Affordable printing made books widely available, rapidly ', ' the spread of science and literacy across Europe.', 'accelerating', ['curtailing', 'stifling', 'deferring'], 'Accelerating means dramatically speeding up!'),
  mStory('s4-12', 'Three-Friend Poll', 'Asking only three friends their favorite book tells you little about a whole school of 600 students. A tiny sample is rarely ', ' of the entire population.', 'representative', ['exclusive', 'conclusive', 'unanimous'], 'A representative sample fairly reflects the larger group!'),
  mStory('s4-13', 'Sudden Brakes', 'When a bus brakes sharply, passengers lurch forward even though nothing pushed them from behind. Their bodies simply maintained their forward motion due to ', '.', 'inertia', ['friction', 'refraction', 'buoyancy'], 'Inertia is an object’s tendency to keep its current state of motion!'),
  mStory('s4-14', 'Firsthand Flight Log', 'A modern textbook summarizes the 1969 Moon landing, whereas Neil Armstrong’s own flight log is a ', ' source recorded at the moment history unfolded.', 'primary', ['secondary', 'derivative', 'speculative'], 'Primary sources are firsthand records from the time itself!'),
  mStory('s4-15', 'Kingfisher Express', 'Early bullet trains caused loud sonic booms exiting tunnels. Engineers reshaped the nose after a kingfisher’s sleek beak, which dives with almost zero splash — a triumph of ', '.', 'biomimicry', ['cartography', 'metallurgy', 'taxonomy'], 'Bio (life) + mimicry = engineering inspired by nature!'),
  mStory('s4-16', 'Echo Chamber', 'If a feed only recommends videos matching views you already hold, you rarely encounter fresh perspectives. Over time, this narrows curiosity inside an informational ', '.', 'filter bubble', ['open forum', 'peer review', 'case study'], 'A filter bubble limits exposure to diverse viewpoints!'),
  mStory('s4-17', 'Matching Coastlines', 'The coastlines of South America and Africa fit like puzzle pieces, and matching fossils span both shores. Together, these independent lines of evidence ', ' continental drift.', 'corroborate', ['contradict', 'invalidate', 'obstruct'], 'Corroborate means multiple independent clues supporting a theory!'),
  mStory('s4-18', 'Scratchpad Advantage', 'Memorizing twelve random digits while solving an equation overwhelms short-term memory. Offloading intermediate steps onto paper prevents cognitive ', '.', 'overload', ['retention', 'synthesis', 'fluency'], 'Offloading steps frees working memory from overload!'),
  mStory('s4-19', 'The Silent Tray', 'Maya tested whether classical music helped bean sprouts grow faster. To be sure sunlight or water wasn’t the real cause, she kept an identical silent tray as her ', ' group.', 'control', ['variable', 'experimental', 'hypothesis'], 'A control group provides the baseline for fair comparison!'),
  mStory('s4-20', 'The Two-Hour Trap', 'Leo disliked the video game after ten minutes, yet kept playing for two hours solely because he had already spent his allowance on it. Economists call that trap the ', ' fallacy.', 'sunk-cost', ['compound', 'opportunity', 'equilibrium'], 'The sunk-cost fallacy clings to a bad choice because of past cost!'),
  mStory('s4-21', 'Midnight Glow', 'Blue light from screens late at night tricks the brain into thinking it is still midday, suppressing melatonin and ', ' the onset of restful sleep.', 'impeding', ['inducing', 'sustaining', 'regulating'], 'Late blue light impedes (delays/blocks) the body’s sleep signal!'),
  mStory('s4-22', 'Forty-Two Folds', 'Folding a sheet of paper in half doubles its thickness each time. Because doubling compounds so fast, 42 imaginary folds would grow ', ' enough to reach the Moon!', 'exponentially', ['gradually', 'linearly', 'uniformly'], 'Doubling at every step creates explosive exponential growth!'),
  mStory('s4-23', 'Missing Data', 'Looking only at planes that landed safely showed bullet holes in the wings, not the engines. Statistician Abraham Wald realized armor belonged on the engines — planes struck there had never ', ' to be counted!', 'returned', ['attempted', 'maneuvered', 'ascended'], 'Missing data from unseen failures is classic survivorship bias!'),
  mStory('s4-24', 'Coral Partners', 'Microscopic algae live inside coral polyps, converting sunlight into sugars for the coral while the coral shelters the algae. Both organisms thrive in a ', ' relationship.', 'mutualistic', ['parasitic', 'predatory', 'commensal'], 'Mutualistic symbiosis actively benefits BOTH partners!'),
  mStory('s4-25', 'Interest on Interest', 'Even modest savings grow dramatically over thirty years when interest earns interest on itself. Time transforms steady deposits into ', ' growth.', 'exponential', ['linear', 'static', 'cyclical'], 'Compounding creates curved exponential growth!'),
  mStory('s4-26', 'Frame of Reference', 'Seen from the sidelines, a runner’s tossed ball traces a graceful parabolic arc; ', ', from the runner’s own hands it simply rises straight up and drops straight back down.', 'conversely', ['therefore', 'consequently', 'furthermore'], '"Conversely" switches to the opposite frame of reference!'),
  mStory('s4-27', 'Invisible Dragons', 'A claim like "invisible dragons live in my garage and leave zero detectable traces" cannot be tested by any observation. True scientific hypotheses must be ', '.', 'falsifiable', ['unanimous', 'perpetual', 'plausible'], 'Science requires predictions that could in principle be proven wrong!'),
  mStory('s4-28', 'Playground Swing', 'Pushing someone on a swing works best when each push matches the swing’s natural rhythm. Timing energy to that exact natural frequency builds ', '.', 'resonance', ['resistance', 'turbulence', 'inertia'], 'Resonance amplifies motion when pushes match natural frequency!'),
  mStory('s4-29', 'Unlucky Tuesdays', 'After deciding Tuesday is always unlucky, Sam remembered every spilled drink on Tuesdays while effortlessly forgetting smooth Tuesdays. His mind was falling for ', ' bias.', 'confirmation', ['measurement', 'anchoring', 'hindsight'], 'Confirmation bias selectively notices evidence that agrees with an existing belief!'),
  mStory('s4-30', 'The Placeholder Breakthrough', 'Roman numerals lacked a symbol for zero, making multi-digit arithmetic painfully cumbersome. Indian mathematicians’ place-value zero ', ' calculation worldwide.', 'revolutionized', ['perpetuated', 'impeded', 'standardized'], 'Place-value zero revolutionized arithmetic and modern computing!'),
  mStory('s4-31', 'Arctic Ice Loop', 'Bright white Arctic ice reflects most sunlight back into space, keeping polar regions cool. As ice melts into dark ocean water, the sea absorbs more heat, ', ' further warming.', 'amplifying', ['mitigating', 'stabilizing', 'neutralizing'], 'Positive feedback loops amplify an initial change!'),
  mStory('s4-32', 'Twenty-Four Jams', 'Shoppers offered six jam flavors were far more likely to buy a jar happily than shoppers faced with twenty-four nearly identical options. Too many choices can trigger decision ', '.', 'paralysis', ['precision', 'momentum', 'consensus'], 'Too many competing choices can freeze decision-making (paralysis)!'),
];

const mInference = (id, title, sentences, evidenceIdx, question, answer, distractors, tip, evidenceNote) => ({
  id,
  kind: 'inference',
  title,
  sentences,
  evidenceIdx,
  question,
  before: `${sentences.join(' ')} `,
  after: '',
  answer,
  options: [answer, ...distractors],
  tip,
  evidenceNote,
});

// Tier 2 Multi-Sentence Case-File Inference Mysteries (10)
const TIER2_INFERENCE = [
  mInference(
    's2-inf-01',
    'The Porch Boots',
    [
      'Muddy footprints led from the back porch straight to the cookie jar at 4:00 PM.',
      'Mia wore her brand-new dry white sneakers all afternoon while reading on the couch.',
      'Her little brother Sam had just come inside from jumping in garden puddles.',
    ],
    2,
    'Who most likely left the muddy footprints?',
    'Sam',
    ['Mia', 'The mail carrier', 'Nobody'],
    'Compare what both kids were doing right before 4:00 PM — whose shoes were wet and muddy?',
    'Sentence 3 proves Sam was just outside in muddy garden puddles, while Mia’s sneakers stayed dry!'
  ),
  mInference(
    's2-inf-02',
    'The Empty Bowl',
    [
      'Before leaving for school, Leo poured crisp dry kibble into the puppy’s blue bowl.',
      'When he came home, the bowl was licked shiny clean and a squeaky ball sat beside it.',
      'Meanwhile, the cat had been napping upstairs behind a closed bedroom door all day.',
    ],
    2,
    'How do we know the cat did NOT eat the kibble?',
    'The bedroom door stayed shut',
    ['The bowl was blue', 'The kibble was crunchy', 'A ball sat nearby'],
    'Check Sentence 3 to find the detail that proves the cat could not even reach the kitchen!',
    'Sentence 3 states the cat was behind a closed bedroom door upstairs all day!'
  ),
  mInference(
    's2-inf-03',
    'The Cold Picnic',
    [
      'Nora packed warm soup into a silver thermos at 8:00 AM for her class hike.',
      'At lunchtime, she twisted open the lid and realized she had forgotten to close the rubber seal tight.',
      'When she poured a cup, no steam rose at all and the soup felt chilly.',
    ],
    1,
    'Why did Nora’s soup turn cold before lunch?',
    'The lid seal was left loose',
    ['She packed it too early', 'The thermos was silver', 'The hike was uphill'],
    'Re-read Sentence 2 — what small packing mistake let all the warmth escape?',
    'Sentence 2 reveals the rubber seal wasn’t closed tight, letting heat leak out!'
  ),
  mInference(
    's2-inf-04',
    'The Melted Crayon',
    [
      'Kai left his box of wax crayons on the sunny south windowsill before recess.',
      'The classroom heater was switched off because it was a warm May afternoon.',
      'After lunch, the red and yellow crayons had slumped into bright puddles on the paper.',
    ],
    0,
    'What caused the crayons to melt?',
    'Direct sunlight through the window',
    ['The classroom heater', 'A spilled juice box', 'Heavy textbooks'],
    'Check Sentences 1 and 2 — one heat source was turned OFF, while another shone right on the box!',
    'Sentence 1 places the wax crayons in direct sun on the south windowsill, while Sentence 2 rules out the heater!'
  ),
  mInference(
    's2-inf-05',
    'The Broken Whistle',
    [
      'Coach Rivera blew her shiny metal whistle three times, yet only a faint puff of air came out.',
      'Looking closely at the side slot, she spotted a tiny dried pea wedged tightly in the corner so it could not rattle.',
      'Once she shook the stuck pea loose with a toothpick, the whistle trilled loudly across the field.',
    ],
    1,
    'Why was the whistle silent at first?',
    'Its rattling pea was jammed',
    ['Coach blew too softly', 'The metal was too cold', 'The field was too windy'],
    'Look at Sentence 2 — what small part inside the whistle needs to move freely to make sound?',
    'Sentence 2 shows the rattling pea was wedged tight so it couldn’t vibrate until freed!'
  ),
  mInference(
    's2-inf-06',
    'The Wilted Fern',
    [
      'Zoe kept two identical green ferns in her bedroom — one on the sunny shelf and one inside her dark closet.',
      'She gave both plants the exact same splash of cool water every Monday and Thursday.',
      'Two weeks later, the shelf fern sprouted new curls while the closet fern turned pale and droopy.',
    ],
    0,
    'What did the closet fern lack that made it droop?',
    'Sunlight',
    ['Water', 'Fresh soil', 'A bigger pot'],
    'Notice what stayed the SAME for both plants (Sentence 2) vs. what was DIFFERENT (Sentence 1)!',
    'Sentence 1 shows both got equal water, but only the shelf fern received sunlight!'
  ),
  mInference(
    's2-inf-07',
    'The Missing Hat',
    [
      'Omar hung his striped winter hat on Hook #4 before gym class started.',
      'During gym, nobody walked into the hallway except the art teacher carrying paint jars.',
      'After class, Omar found his hat lying neatly on the floor directly beneath Hook #4 next to a loose plastic screw.',
    ],
    2,
    'What most likely happened to Omar’s hat?',
    'The hook broke off and dropped it',
    ['The art teacher borrowed it', 'A classmate hid it in gym', 'Wind blew it out a window'],
    'Check the clue right beside the hat in Sentence 3!',
    'Sentence 3 notes a loose screw right beneath Hook #4, showing the hook failed on its own!'
  ),
  mInference(
    's2-inf-08',
    'The Quiet Clock',
    [
      'Grandpa’s wooden wall clock chimed cleanly at noon, yet stood frozen at 1:15 when Elena checked it at dinner.',
      'The power in the house had never flickered, because the kitchen microwave clock still showed 6:05.',
      'When Elena opened the back cover, she saw the single AA battery had rusted flat.',
    ],
    1,
    'Which clue rules out a whole-house power outage?',
    'The microwave clock kept running',
    ['The wall clock was wooden', 'It chimed cleanly at noon', 'Dinner started at 6:05'],
    'Re-read Sentence 2 — what other appliance proved electricity was still flowing?',
    'Sentence 2 proves electricity never went out because the microwave clock stayed accurate!'
  ),
  mInference(
    's2-inf-09',
    'The Tallest Sprout',
    [
      'Ben planted three bean seeds in Cups A, B, and C on Sunday afternoon.',
      'Cup A sat by a bright window, Cup B sat in a shady corner, and Cup C stayed inside the cold fridge.',
      'By Friday morning, only Cup A had pushed a sturdy green stem above the dirt.',
    ],
    1,
    'What two things helped Cup A sprout fastest?',
    'Warmth and bright light',
    ['Cold air and shade', 'Extra dirt and ice', 'Darkness and wind'],
    'Compare Cup A’s spot against Cup B (shady) and Cup C (cold fridge) in Sentence 2!',
    'Sentence 2 contrasts Cup A’s sunny warmth against the shade (B) and cold fridge (C)!'
  ),
  mInference(
    's2-inf-10',
    'The Sidewalk Note',
    [
      'Lila chalked a giant hopscotch game on the driveway right after breakfast.',
      'At 2:00 PM she looked outside and saw dark storm puddles and faint pastel streaks where the squares had been.',
      'Nobody had driven a car up the driveway all day.',
    ],
    1,
    'What erased Lila’s chalk drawing?',
    'An afternoon rainstorm',
    ['A passing bicycle', 'The family car', 'A broom sweeping'],
    'Look at the two clues right next to the chalk streaks in Sentence 2!',
    'Sentence 2 points to fresh storm puddles that washed the chalk into faint streaks!'
  ),
  mInference(
    's2-inf-11',
    'The Mystery Pawprints',
    [
      'Ben woke up to find two strawberry muffins missing from the low kitchen stool.',
      'A trail of sticky pink crumbs led straight from the stool to the dog’s bed in the laundry room.',
      'Ben’s little sister was still fast asleep upstairs with clean hands.',
    ],
    1,
    'Who most likely ate the strawberry muffins?',
    'The family dog',
    ['Ben’s little sister', 'A bird outside', 'The mail carrier'],
    'Follow the trail of pink crumbs in Sentence 2 to see where it ends!',
    'Sentence 2 traces the sticky muffin crumbs directly to the dog’s bed!'
  ),
  mInference(
    's2-inf-12',
    'The Empty Bird Feeder',
    [
      'Grandma filled the hanging bird feeder with sunflower seeds right after lunch.',
      'Ten minutes later, a plump gray squirrel leaped from the oak branch, clung upside down, and shook seeds onto the grass.',
      'By sunset, the feeder tube was completely empty and the squirrel’s cheeks were bulging.',
    ],
    1,
    'How did the squirrel reach the hanging feeder?',
    'By jumping from a nearby oak branch',
    ['By climbing a wooden ladder', 'By flying with cardboard wings', 'By digging under the porch'],
    'Re-read Sentence 2 to see exactly where the squirrel leaped from!',
    'Sentence 2 explains that the squirrel leaped straight from the oak branch onto the feeder!'
  ),
  mInference(
    's2-inf-13',
    'The Shrinking Snowman',
    [
      'Aiden built a tall snowman in the sunny front yard on Saturday morning.',
      'On Sunday afternoon, a warm southerly breeze raised the temperature to 52°F.',
      'By dinner, only a carrot, two pebbles, and a wide wet puddle remained on the grass.',
    ],
    1,
    'What caused Aiden’s snowman to disappear?',
    'Warm weather melted the snow',
    ['Someone carried it into a truck', 'A dog buried the carrot underground', 'Fresh snow covered it up'],
    'Check the temperature clue in Sentence 2!',
    'Sentence 2 shows a warm 52°F breeze melted the snowman into a wet puddle!'
  ),
  mInference(
    's2-inf-14',
    'The Locked Lunchbox',
    [
      'At recess, Chloe reached into her backpack and pulled out a bright red lunchbox covered in dinosaur stickers.',
      'She always carries a blue lunchbox with a silver star patch on the front.',
      'Looking inside the red lid, she spotted the name "MATEO" written in black marker.',
    ],
    2,
    'Why did Chloe have the wrong lunchbox?',
    'She accidentally grabbed Mateo’s lunchbox',
    ['Her blue lunchbox turned red', 'The cafeteria painted new stickers', 'She left her backpack at home'],
    'Check the name written inside the lid in Sentence 3!',
    'Sentence 3 reveals Mateo’s name inside the lid, proving Chloe grabbed his lunchbox by mistake!'
  ),
  mInference(
    's2-inf-15',
    'The Silent Flashlight',
    [
      'Omar clicked his camping flashlight inside the tent, and the bulb stayed dark.',
      'When he unscrewed the bottom cap, one battery had been inserted backward with its flat side facing the bulb.',
      'As soon as he flipped that battery around to match the plus sign, a bright beam lit up the tent.',
    ],
    1,
    'Why did the flashlight fail to turn on at first?',
    'One battery was facing the wrong way',
    ['The glass lens was cracked', 'The tent roof blocked the light', 'Both batteries were missing'],
    'Look at what Omar discovered when he opened the cap in Sentence 2!',
    'Sentence 2 shows one battery was put in backward—flipping it fixed the circuit right away!'
  ),
  mInference(
    's2-inf-16',
    'The Soggy Comic Book',
    [
      'Tessa left her favorite comic book flat on the backyard picnic table before heading inside.',
      'At 6:00 AM, the automatic lawn sprinklers popped up and sprayed the entire yard for fifteen minutes.',
      'When Tessa came outside after breakfast, the comic pages were wrinkled and dripping wet.',
    ],
    1,
    'What soaked Tessa’s comic book?',
    'The morning lawn sprinklers',
    ['An overturned lemonade cup', 'A leaky kitchen faucet', 'A melting snowman'],
    'Check what sprayed water across the yard at 6:00 AM in Sentence 2!',
    'Sentence 2 points directly to the automatic lawn sprinklers spraying the yard!'
  ),
  mInference(
    's2-inf-17',
    'The Vanishing Ice Pop',
    [
      'Noah unwrapped a purple grape ice pop and set it on a plate beside the sunny patio chair.',
      'He ran inside for ten minutes to find his missing soccer cleats.',
      'When he returned, only a wooden stick sat inside a sticky purple lake on the plate.',
    ],
    0,
    'Why did the ice pop turn into a puddle so quickly?',
    'It sat unrefrigerated in the hot sun',
    ['A raccoon licked the whole plate dry', 'The wooden stick absorbed the juice', 'Noah dropped it into a pool'],
    'Check WHERE Noah left the frozen treat in Sentence 1!',
    'Sentence 1 shows Noah left the ice pop out by the sunny patio chair where sunlight melted it!'
  ),
  mInference(
    's2-inf-18',
    'The Jumbled Puzzles',
    [
      'Three puzzle boxes tumbled off the closet shelf and spilled onto the rug together.',
      'Zoe flipped each piece over and noticed the ocean pieces had blue backs, the jungle pieces had green backs, and the space pieces had black backs.',
      'Within five minutes, she sorted every piece back into its right box without even looking at the pictures.',
    ],
    1,
    'How did Zoe sort the three mixed puzzles so fast?',
    'Each puzzle had a different back color',
    ['She measured every piece with a ruler', 'She glued the edge pieces first', 'The boxes sorted themselves'],
    'Look at the clever clue Zoe spotted on the backs of the pieces in Sentence 2!',
    'Sentence 2 explains each puzzle had its own unique back color (blue, green, or black)!'
  ),
  mInference(
    's2-inf-19',
    'The Muddy Hallway',
    [
      'Dad noticed four muddy boot prints leading from the front mat straight to the coat closet.',
      'Both of Maya’s sneakers on the shoe rack were spotless and bone dry.',
      'Inside the closet, Leo’s green rain boots were still dripping wet and caked with brown clay.',
    ],
    2,
    'Who tracked mud into the hallway?',
    'Leo',
    ['Maya', 'The neighbor’s cat', 'Nobody came inside'],
    'Check which pair of shoes was still wet and covered in clay in Sentence 3!',
    'Sentence 3 points to Leo’s wet, clay-caked rain boots as the exact match for the muddy prints!'
  ),
  mInference(
    's2-inf-20',
    'The Squeaky Door',
    [
      'Every time Mom opened the pantry door, the top metal hinge let out a loud squeak.',
      'She wiped the hinge clean and squeezed two drops of cooking oil onto the dry metal pin.',
      'After swinging the door back and forth twice, it glided open in total silence.',
    ],
    1,
    'What stopped the pantry door from squeaking?',
    'Oiling the dry metal hinge pin',
    ['Painting the wooden door blue', 'Taking the door off the closet', 'Closing the kitchen window'],
    'Look at what Mom put on the hinge in Sentence 2!',
    'Sentence 2 shows two drops of oil lubricated the dry metal hinge so it stopped squeaking!'
  ),
];

// Tier 3 Multi-Sentence Case-File Inference & Fair-Test Mysteries (10)
const TIER3_INFERENCE = [
  mInference(
    's3-inf-01',
    'The Flawed Race',
    [
      'Devon wanted to test whether wide rubber wheels rolled farther than narrow plastic wheels on his toy ramp.',
      'He rolled the wide-wheel car down a steep wooden board and the narrow-wheel car down a flat carpeted hallway.',
      'When the wide-wheel car traveled twice as far, Devon announced that wide wheels always win.',
    ],
    1,
    'Why is Devon’s experiment NOT a fair scientific test?',
    'He changed the ramp surface too',
    ['He used toy cars instead of bikes', 'Wide wheels are always slower', 'He should have rolled three cars'],
    'In a fair test, only ONE thing should change! Look closely at Sentence 2 — what else did Devon change?',
    'Sentence 2 reveals he changed BOTH the wheels AND the ramp/surface, making it impossible to know which caused the win!'
  ),
  mInference(
    's3-inf-02',
    'The Library Slip',
    [
      'A rare bird-watching guide vanished from the third-floor shelf sometime on Tuesday.',
      'The sign-in log showed only three visitors visited Floor 3 that day: Maya at 10 AM, Felix at noon, and Priya at 3 PM.',
      'The librarian clearly remembered straightening that exact bird guide on the shelf at 2:15 PM.',
    ],
    2,
    'Which visitor is the ONLY person who could have taken the book?',
    'Priya',
    ['Maya', 'Felix', 'The librarian'],
    'Match the timestamp in Sentence 3 against the visitor times in Sentence 2!',
    'Sentence 3 proves the book was still on the shelf at 2:15 PM, ruling out Maya (10 AM) and Felix (noon) — leaving Priya (3 PM)!'
  ),
  mInference(
    's3-inf-03',
    'The Rusty Bench',
    [
      'Two iron benches stood in the same park: one under a dry picnic roof and one beside the misty waterfall.',
      'Both benches were painted the exact same summer and made from the same iron bars.',
      'Three years later, the waterfall bench was flaky with orange rust while the roofed bench looked smooth.',
    ],
    0,
    'What factor best explains why only the waterfall bench rusted?',
    'Constant spray of moisture',
    ['Different iron factories', 'Paint that was too old', 'Visitors sitting harder'],
    'Compare the exact location of both benches in Sentence 1 — what touches the iron near a waterfall?',
    'Sentence 1 shows constant waterfall mist supplies the water that drives iron rusting!'
  ),
  mInference(
    's3-inf-04',
    'The Bakery Contradiction',
    [
      'Toby claimed, "I couldn’t have touched the blueberry pie because I stayed outside mowing the lawn until 5:00 PM!"',
      'His sister looked down and noticed dark purple berry smudges across the cuffs of Toby’s clean indoor slippers.',
      'Outside on the porch, the lawnmower still sat dry under its dust cover with a full tank of gas.',
    ],
    2,
    'Which detail directly contradicts Toby’s mowing excuse?',
    'The mower stayed under its cover',
    ['Dinner started at 5:00 PM', 'Blueberries are dark purple', 'He owned indoor slippers'],
    'Look at Sentence 3 — what proves the lawnmower was never even used?',
    'Sentence 3 directly contradicts Toby’s story: the lawnmower never left its dust cover!'
  ),
  mInference(
    's3-inf-05',
    'The Sinking Boat',
    [
      'Amina rolled a lump of modeling clay into a tight solid ball, and it sank straight to the bottom of the tub.',
      'Using the exact same lump of clay, she pinched it into a wide hollow bowl shape and set it gently on the water.',
      'This time the clay floated proudly and even carried five shiny pennies!',
    ],
    1,
    'What changed to make the exact same clay float?',
    'Its hollow shape trapped air',
    ['The water grew warmer', 'The clay became lighter', 'The pennies pulled it up'],
    'Re-read Sentence 2 — the clay’s weight stayed identical, so what geometric property changed?',
    'Sentence 2 shows reshaping the clay into a hollow bowl increased its volume so it displaced more water!'
  ),
  mInference(
    's3-inf-06',
    'The Mountain Ears',
    [
      'As the family car climbed steadily up the winding mountain highway, Sam’s sealed snack bag puffed up like a tight pillow.',
      'Nobody had opened the bag or heated the car, and the temperature inside stayed cool.',
      'When they drove back down to the seaside valley, the bag shrank right back to its normal flat shape.',
    ],
    0,
    'Why did the sealed snack bag puff up high in the mountains?',
    'Outside air pressure dropped',
    ['More chips appeared inside', 'The car heater warmed it', 'Sea water leaked in'],
    'Look at Sentence 1 and Sentence 3 — how does outside air change as altitude climbs?',
    'At high altitude (Sentence 1), outside air pressure drops, allowing the trapped sea-level air inside the bag to expand!'
  ),
  mInference(
    's3-inf-07',
    'The Silent Alarm',
    [
      'Every morning at 7:00 AM, the solar-powered garden fountain starts splashing automatically.',
      'On Wednesday morning, the fountain pump stayed completely quiet even though its water basin was full.',
      'Checking the weather app, Noah noticed a thick bank of dark storm clouds had blocked the sun since dawn.',
    ],
    2,
    'Why did the fountain stay silent on Wednesday morning?',
    'Storm clouds blocked solar power',
    ['The basin ran out of water', 'The pump broke overnight', 'Wednesday is its rest day'],
    'Connect Sentence 1 (how it is powered) with the weather clue in Sentence 3!',
    'Sentence 1 notes it is solar-powered, and Sentence 3 shows heavy storm clouds cut off sunlight!'
  ),
  mInference(
    's3-inf-08',
    'The Shortcut Map',
    [
      'Trail Red is 2 miles long, flat, and paved smoothly for strollers.',
      'Trail Blue is only 1.5 miles long, yet climbs a steep boulder ridge where hikers must scramble slowly on hands and knees.',
      'Starting at the exact same minute, the Trail Red hikers reached the lookout 20 minutes before the Trail Blue hikers.',
    ],
    1,
    'Why did the shorter trail take longer to finish?',
    'Steep boulders slowed hikers down',
    ['Trail Red had better signs', 'Trail Blue was actually 4 miles', 'The Blue hikers started late'],
    'Compare the terrain description of Trail Blue in Sentence 2 against Trail Red!',
    'Sentence 2 explains that scrambling over steep boulders slowed hikers far more than the extra half-mile of flat pavement!'
  ),
  mInference(
    's3-inf-09',
    'The Missing Shadow',
    [
      'At 9:00 AM, the flagpole cast a long shadow stretching far across the western grass.',
      'At 12:00 noon, the shadow shrank to a tiny stub huddled right underneath the base of the pole.',
      'By 4:00 PM, the long shadow had flipped completely over to point toward the eastern fence.',
    ],
    1,
    'Where was the Sun positioned at 12:00 noon?',
    'Almost directly overhead',
    ['Behind the western fence', 'Below the horizon', 'Low in the eastern sky'],
    'Look at how tiny and centered the shadow became in Sentence 2!',
    'Sentence 2 shows the shadow shrank directly beneath the pole, proving the Sun was almost straight overhead!'
  ),
  mInference(
    's3-inf-10',
    'The Twin Thermometers',
    [
      'Clara wrapped one thermometer in black construction paper and an identical thermometer in bright white paper.',
      'She laid both side by side on the sunny porch table for twenty minutes.',
      'When she checked the readings, the black-wrapped thermometer was 11 degrees warmer than the white one.',
    ],
    2,
    'What scientific conclusion does Clara’s evidence support?',
    'Dark surfaces absorb more heat',
    ['White paper makes ice', 'Thermometers fail in sunlight', 'Black paper creates wind'],
    'Look at the only difference between the two fair-test setups (Sentence 1) and the result (Sentence 3)!',
    'Sentence 3 proves dark black paper absorbed far more radiant heat from sunlight than reflective white paper!'
  ),
  mInference(
    's3-inf-11',
    'The Rusty Bike Chain',
    [
      'Nora oiled her bicycle chain before riding home through a salty puddle near the ocean pier.',
      'Her brother’s un-oiled bike rolled through the exact same puddle right behind her.',
      'Three days later, Nora’s chain still spun smoothly while her brother’s chain was crusted with orange rust.',
    ],
    2,
    'What did the thin coat of oil prevent?',
    'Salty water contacting the bare metal',
    ['The tires from rolling in sand', 'The sun from warming the spokes', 'The pedals from turning backward'],
    'Compare both bikes’ identical puddle ride against their different outcomes in Sentence 3!',
    'Sentence 3 shows the oiled chain resisted rust, proving oil shielded bare metal from corrosive salt water!'
  ),
  mInference(
    's3-inf-12',
    'The Sinking Orange',
    [
      'In science lab, Tariq dropped an unpeeled orange into a deep water tank and watched it bob near the surface.',
      'He peeled off the thick, spongy rind and dropped the bare orange segments back into the exact same tank.',
      'Immediately, the peeled orange sank straight to the glass bottom.',
    ],
    1,
    'Why did the whole orange float before Tariq peeled it?',
    'Tiny air pockets inside the spongy peel',
    ['The tank water got colder overnight', 'Orange juice turned heavier in air', 'Peeling added extra seeds inside'],
    'Look at what Tariq removed in Sentence 2 — how is the rind’s texture described?',
    'Sentence 2 highlights the thick, spongy rind full of trapped air pockets that gave the unpeeled orange buoyancy!'
  ),
  mInference(
    's3-inf-13',
    'The Echoing Gym',
    [
      'During band rehearsal in the empty gym, every snare drum beat bounced loudly off the bare concrete walls.',
      'Before the evening concert, parents hung heavy velvet curtains and rolled out rows of padded chairs.',
      'Once the room filled with curtains, chairs, and listeners, the sharp echo almost vanished.',
    ],
    2,
    'What caused the harsh echo to fade during the concert?',
    'Soft fabrics and people absorbed sound',
    ['The drummer played half as fast', 'Concrete walls shrank in the heat', 'The gym doors blew open outside'],
    'Compare what changed between rehearsal and the concert in Sentences 2 and 3!',
    'Sentence 3 confirms that soft curtains, padded chairs, and people absorbed sound waves instead of bouncing them back!'
  ),
  mInference(
    's3-inf-14',
    'The Dewy Pitcher',
    [
      'Mina filled a dry metal pitcher with ice water and set it on a coaster on the humid porch.',
      'Five minutes later, sparkling droplets coated the entire outside of the pitcher even though the rim was completely dry.',
      'When she poured out the water and checked the metal seams, not a single leak existed.',
    ],
    1,
    'Where did the water droplets on the outside come from?',
    'Water vapor in the warm humid air',
    ['Tiny pinholes in the metal seams', 'Ice cubes splashing over the rim', 'Rain falling through the porch roof'],
    'Check Sentences 2 and 3 — the rim stayed dry and there were no leaks, so what touched the cold outside?',
    'Sentence 2 shows droplets formed on a dry, leak-free outside wall via condensation of humid air vapor!'
  ),
  mInference(
    's3-inf-15',
    'The Tilted Compass',
    [
      'Jude held a hiking compass steady on a picnic table and saw its red needle point north toward the pines.',
      'As soon as he laid his heavy steel flashlight right beside the compass rim, the needle swung wildly east.',
      'When he slid the flashlight two feet away, the needle snapped right back toward the northern pines.',
    ],
    1,
    'Why did the compass needle suddenly point east?',
    'The steel flashlight pulled the magnet',
    ['Earth’s magnetic north moved east', 'Wind pushed the needle through glass', 'The pine trees blocked magnetism'],
    'Watch what moved right next to the compass the exact moment the needle swung in Sentence 2!',
    'Sentence 2 proves the nearby steel flashlight interfered magnetically with the compass needle!'
  ),
  mInference(
    's3-inf-16',
    'The Paper Bridge Test',
    [
      'Owen balanced a flat sheet of notebook paper across two books, and it collapsed under just three pennies.',
      'Next, he folded an identical sheet into crisp accordion pleats like a paper fan and spanned the same gap.',
      'The pleated bridge held forty-two pennies before bending.',
    ],
    1,
    'What made the second bridge fourteen times stronger?',
    'Folding the paper into rigid ridges',
    ['Using thicker cardboard instead', 'Placing the two books closer together', 'Swapping pennies for lighter coins'],
    'Notice the paper and gap stayed identical — what single structural change did Owen make in Sentence 2?',
    'Sentence 2 shows accordion pleats stiffened the exact same paper so it resisted downward bending!'
  ),
  mInference(
    's3-inf-17',
    'The Missing Sourdough',
    [
      'Chef Lin mixed two identical jars of bread dough with yeast, flour, and water.',
      'She placed Jar A inside the warm sunny kitchen and Jar B inside the chilly 40°F refrigerator.',
      'Two hours later, Jar A had puffed to double its height while Jar B had barely budged.',
    ],
    2,
    'What does Chef Lin’s fair test show about yeast?',
    'Warmth speeds up yeast activity',
    ['Refrigerators remove flour from dough', 'Yeast needs total darkness to rise', 'Cold air turns dough into stone'],
    'Compare the only difference in setup (Sentence 2) with the height difference in Sentence 3!',
    'Sentence 3 proves warm temperatures accelerated the yeast’s gas production while cold slowed it down!'
  ),
  mInference(
    's3-inf-18',
    'The Saltwater Egg',
    [
      'An egg sank straight to the bottom of a tall glass filled with plain tap water.',
      'Priya stirred six spoonfuls of table salt into the water until it completely dissolved.',
      'When she lowered the same egg back in, it floated right near the top of the glass.',
    ],
    1,
    'Why did the egg start floating on the second try?',
    'Dissolved salt made the water denser',
    ['The egg shell absorbed air bubbles', 'Stirring warmed the glass rim', 'The egg lost half its weight'],
    'Look at what Priya changed about the water itself in Sentence 2!',
    'Sentence 2 shows dissolved salt increased the water’s density above the egg’s density, lifting the egg upward!'
  ),
  mInference(
    's3-inf-19',
    'The Midnight Owl Pellets',
    [
      'Park rangers wondered what wild owls hunted near the meadow without disturbing the sleeping birds.',
      'Beneath the tall pine roosts, they collected regurgitated pellets containing tiny intact rodent skulls and beetle shells.',
      'No fish scales or berry seeds appeared in any of the forty pellets they examined.',
    ],
    1,
    'Which food source do the pellets confirm the meadow owls ate?',
    'Small rodents and crunchy beetles',
    ['River trout and minnows', 'Wild blackberries and acorns', 'Pine needles and tree bark'],
    'Inspect the exact physical remains found inside the pellets in Sentence 2!',
    'Sentence 2 provides direct evidence of rodent skulls and beetle shells inside the owls’ pellets!'
  ),
  mInference(
    's3-inf-20',
    'The Split Rain Gauge',
    [
      'Hana set an open glass rain gauge in the middle of the open lawn and a second gauge right under a leafy oak.',
      'After a brief ten-minute drizzle, the lawn gauge read 4 millimeters while the oak gauge was still bone dry.',
      'Only after an hour of heavy rain did water finally start dripping into the oak gauge.',
    ],
    1,
    'Why did the oak gauge stay dry during the short drizzle?',
    'Dense tree leaves intercepted the light rain',
    ['Rain clouds avoided the oak tree', 'The oak gauge had a sealed lid', 'Warm grass melted extra water'],
    'Compare the two locations in Sentence 1 with the early drizzle result in Sentence 2!',
    'Sentence 2 shows the leafy oak canopy caught and held light drizzle before heavier rain finally dripped through!'
  ),
];

// Tier 4 Multi-Sentence Inference, Bias & Evidence-Evaluation Cases (10)
const TIER4_INFERENCE = [
  mInference(
    's4-inf-01',
    'The App Review Trap',
    [
      'A new math app proudly advertised: "98% of surveyed users love our daily lessons!"',
      'Reading the tiny footnote, Maya noticed the survey popup ONLY appeared after a user finished 30 straight days of streaks.',
      'Thousands of students who quit frustrated during Week 1 never even saw the survey prompt.',
    ],
    1,
    'Why is the app’s 98% claim statistically misleading?',
    'It excludes early quitters',
    ['30 days is too short', 'Footnotes are always illegal', 'Percentages cannot reach 98%'],
    'Look at Sentence 2 — WHO was allowed to answer the survey, and who was left out?',
    'Sentence 2 exposes classic survivorship/selection bias: polling only 30-day loyalists filters out dissatisfied users!'
  ),
  mInference(
    's4-inf-02',
    'The Umbrella Fallacy',
    [
      'City data analysts discovered that on days when more residents carry umbrellas, traffic accidents rise by 25%.',
      'A radio host joked that banning umbrellas would instantly make city highways safer.',
      'Meteorologists pointed out that heavy rainstorms simultaneously trigger both umbrella use and slippery roads.',
    ],
    2,
    'What logical error did the radio host make?',
    'Confusing correlation with causation',
    ['Ignoring winter snowstorms', 'Counting pedestrians twice', 'Using an outdated map'],
    'Re-read Sentence 3 — what hidden third factor actually drives BOTH events?',
    'Sentence 3 identifies rain as the confounding cause behind both umbrellas and slippery roads!'
  ),
  mInference(
    's4-inf-03',
    'The Two-City Average',
    [
      'Town A enjoys mild 65°F days almost year-round, while Town B swings between 10°F winters and 120°F summers.',
      'A travel brochure boasted that both towns share the exact same "pleasant 65°F annual average temperature."',
      'Relying solely on the brochure’s average, a hiker packed only light sweaters for a January trip to Town B.',
    ],
    0,
    'What crucial statistical detail did the brochure’s average hide?',
    'Wide seasonal extremes',
    ['The exact distance between towns', 'How thermometers are calibrated', 'Town A’s rainfall total'],
    'Compare Town A and Town B in Sentence 1 — why can two identical averages feel totally different?',
    'Sentence 1 shows Town B has huge spread/variance (10°F to 120°F), which a single mean completely masks!'
  ),
  mInference(
    's4-inf-04',
    'The Fossil Sequence',
    [
      'Geologists sliced into an undisturbed canyon wall with four horizontal sedimentary rock layers stacked from bottom to top.',
      'Layer 1 (deepest) held ancient trilobites, Layer 2 held fern prints, and Layer 4 (top) held mammal teeth.',
      'No fossils of mammals appeared anywhere inside Layers 1 or 2.',
    ],
    1,
    'Assuming the rock layers were never overturned, which organism lived earliest?',
    'Trilobites',
    ['Ferns', 'Mammals', 'All three lived together'],
    'In undisturbed sedimentary rock (Sentence 1), where do the oldest layers sit?',
    'Deepest sedimentary layers form first, so Layer 1’s trilobites (Sentence 2) are the oldest!'
  ),
  mInference(
    's4-inf-05',
    'The Blind Taste Test',
    [
      'Twenty volunteers rated sparkling water poured from a sleek glass bottle 40% higher than water from a plain plastic cup.',
      'The next week, the exact same volunteers tasted both drinks blindfolded without knowing which container poured them.',
      'Once blindfolded, their ratings for both drinks became virtually identical.',
    ],
    2,
    'What does the blindfolded trial prove about the first week’s ratings?',
    'Packaging shaped expectations',
    ['Glass bottles add minerals', 'Plastic cups change water chemistry', 'Volunteers lost their sense of taste'],
    'Compare Week 1 (seeing the bottle) against Week 2 (blindfolded result in Sentence 3)!',
    'Sentence 3 reveals the preference vanished when labels were hidden, proving expectation/packaging bias!'
  ),
  mInference(
    's4-inf-06',
    'The Alibi Receipt',
    [
      'A museum sketch vanished between 7:00 PM and 7:30 PM during Friday’s power blink.',
      'Suspect K insisted she was eating across town at 7:15 PM and produced a café receipt stamped 7:14 PM.',
      'However, detectives checked the café’s security video and saw the register clock had been running one full hour slow all week.',
    ],
    2,
    'At what actual time did Suspect K buy coffee at the café?',
    '8:14 PM',
    ['6:14 PM', '7:14 PM', '7:30 PM'],
    'Re-read Sentence 3 carefully — if a clock runs 1 hour SLOW, the real time is 1 hour LATER than the stamp!',
    'Sentence 3 proves a stamp of 7:14 PM on an hour-slow clock actually happened at 8:14 PM — after the theft!'
  ),
  mInference(
    's4-inf-07',
    'The Shrinking Graph',
    [
      'Company Z’s ad showed a soaring bar chart where their battery bar looked TEN times taller than their rival’s bar.',
      'Inspecting the vertical axis closely, Priya noticed the chart didn’t start at 0 hours — it began at 9.0 hours!',
      'Company Z’s battery actually lasted 10.0 hours, while the rival’s lasted 9.1 hours.',
    ],
    1,
    'How did Company Z visually exaggerate a tiny 0.9-hour lead?',
    'Truncating the vertical axis',
    ['Using brighter colors', 'Testing batteries in winter', 'Rounding hours to minutes'],
    'Look closely at Sentence 2 — where did the y-axis start instead of zero?',
    'Sentence 2 exposes a truncated y-axis starting at 9.0, making a 10% difference look 10× bigger!'
  ),
  mInference(
    's4-inf-08',
    'The Seed Hypothesis',
    [
      'A student noticed mold grew quickly on damp bread left inside a warm dark cabinet.',
      'She hypothesized that darkness — not moisture — was the main trigger for mold growth.',
      'To test her idea cleanly, she placed one dry slice in the dark cabinet and one damp slice on the bright counter.',
    ],
    2,
    'What is the critical flaw in how she designed her test?',
    'She varied light and moisture together',
    ['Bread never grows mold in light', 'She should have toasted both slices', 'Dark cabinets have no air'],
    'Check Sentence 3 — how many variables differ between the two slices?',
    'Sentence 3 changes BOTH light (dark vs. bright) AND moisture (dry vs. damp) at once, confounding the result!'
  ),
  mInference(
    's4-inf-09',
    'The Silent Witness',
    [
      'An antique bronze bell sat inside a sealed glass dome attached to a vacuum pump.',
      'Before pumping the air out, the tiny motorized hammer struck the bell and everyone heard a crisp ring.',
      'Once all the air was pumped out, students watched the hammer still striking the bell briskly, yet heard total silence.',
    ],
    2,
    'What physical property of sound does this demonstration prove?',
    'Sound waves require a medium',
    ['Glass blocks all vibrations', 'Motors stop working in vacuums', 'Bronze loses magnetism in air'],
    'Notice in Sentence 3 that the hammer STILL struck the bell — so what was missing between the bell and the students’ ears?',
    'Sentence 3 shows vibrations still occurred, proving sound waves cannot travel through empty vacuum without air molecules!'
  ),
  mInference(
    's4-inf-10',
    'The Orchard Paradox',
    [
      'To save money on water, a valley town replaced every shady street tree with heat-absorbing dark asphalt.',
      'That summer, neighborhood air temperatures climbed 7°F higher, forcing residents to run air conditioners nonstop.',
      'In the end, the higher electricity costs far exceeded the tiny savings on tree watering.',
    ],
    1,
    'Which broader systems lesson does this story illustrate?',
    'Short-term cuts can backfire',
    ['Asphalt needs daily watering', 'Air conditioners cool outdoor streets', 'Trees raise summer temperatures'],
    'Connect the money-saving goal in Sentence 1 with the chain reaction in Sentences 2 and 3!',
    'Removing shade triggered an urban heat-island feedback loop (Sentence 2), costing more than it saved!'
  ),
  mInference(
    's4-inf-11',
    'The Ice Cream Spike',
    [
      'A coastal city noticed that monthly ice cream sales and sunburn clinic visits rose and fell together all year.',
      'A blog post urged the mayor to ban ice cream trucks in July to stop residents from getting sunburned.',
      'Weather logs showed that both numbers peaked strictly during hot, cloudless summer weeks.',
    ],
    2,
    'What logical flaw invalidates the blog’s proposal?',
    'A hidden third variable causes both',
    ['Sunburn clinics sell ice cream', 'Ice cream lowers body temperature', 'Weather logs miss winter months'],
    'Look at Sentence 3 — what shared cause drives BOTH ice cream sales and sunburns at the same time?',
    'Sentence 3 reveals hot sunny weather is the confounding variable causing both trends (correlation ≠ causation)!'
  ),
  mInference(
    's4-inf-12',
    'The Missing Armor',
    [
      'Engineers mapped bullet holes on returning cargo planes and saw heavy damage on the wings and tail, but almost none on the engines.',
      'One planner suggested adding thick armor only where the most holes appeared on the wings.',
      'A statistician objected that planes struck in the engines never made it back to the airfield to be counted.',
    ],
    2,
    'Which reasoning error did the statistician catch?',
    'Survivorship bias in the sample',
    ['Rounding errors on wing maps', 'Lack of metal for tail armor', 'Engines are already bulletproof'],
    'Re-read Sentence 3 — which group of planes was completely missing from the airfield data?',
    'Sentence 3 exposes survivorship bias: only returning planes were observed, hiding where fatal hits occurred!'
  ),
  mInference(
    's4-inf-13',
    'The Midnight Pollen Test',
    [
      'A gardener claimed her new purple fertilizer doubled tomato yields compared to last year’s harvest.',
      'This summer, however, she also moved the plants from a shaded porch into full sun and installed a drip timer.',
      'No untreated control plants were grown in the sunny bed for comparison.',
    ],
    1,
    'Why is the gardener’s fertilizer claim unproven?',
    'Multiple variables changed at once',
    ['Tomatoes cannot absorb purple dye', 'Drip timers drown tomato roots', 'Last year’s harvest was unmeasured'],
    'Count how many growing conditions changed simultaneously in Sentence 2!',
    'Sentence 2 shows sunlight and watering changed alongside the fertilizer, confounding any fair cause-and-effect test!'
  ),
  mInference(
    's4-inf-14',
    'The Rare-Coin Alarm',
    [
      'A museum installed a scanner that catches 99% of counterfeit coins, yet still mislabels 1% of genuine coins as fake.',
      'Out of 10,000 coins scanned in a week, only 10 were actually counterfeit while 9,990 were real.',
      'As a result, the alarm flagged 10 true fakes alongside roughly 100 completely genuine coins.',
    ],
    2,
    'Why were most alarm alerts false positives despite 99% accuracy?',
    'Genuine coins vastly outnumber fakes',
    ['The scanner broke mid-week', 'Counterfeits weigh less than 1%', 'Staff forgot to calibrate alarms'],
    'Compare the 10 true fakes against the 100 flagged genuine coins in Sentences 2 and 3!',
    'Sentence 3 illustrates base-rate neglect: 1% of a huge genuine group (100) swamps 99% of a tiny fake group (10)!'
  ),
  mInference(
    's4-inf-15',
    'The Faster Highway',
    [
      'To end rush-hour gridlock, city planners spent millions adding two extra lanes to the main commuter highway.',
      'Within a year, thousands of former train riders switched to driving because the wider road looked inviting.',
      'Soon average commute times were right back to where they started, only with more cars idling.',
    ],
    1,
    'Which feedback pattern explains why congestion returned?',
    'Added capacity attracted new demand',
    ['New asphalt slowed down tires', 'Trains stopped running permanently', 'Drivers forgot highway speed limits'],
    'Look at how commuters changed their behavior in Sentence 2 after the lanes opened!',
    'Sentence 2 demonstrates induced demand: easier driving pulled riders off trains until congestion re-equilibrated!'
  ),
  mInference(
    's4-inf-16',
    'The Average Salary Pitch',
    [
      'A small robotics shop boasted that its "average employee salary" was $140,000 per year.',
      'Public filings revealed nine junior technicians earned $45,000 each while the founder paid himself $995,000.',
      'Half of the staff earned less than a third of the advertised average figure.',
    ],
    1,
    'Why did the mean mislead job applicants?',
    'One extreme outlier skewed the mean',
    ['Technicians worked only half-time', 'The shop forgot to count the founder', 'Salaries dropped after filings'],
    'Compare the nine technicians’ pay against the single outlier in Sentence 2!',
    'Sentence 2 shows one $995,000 outlier pulled the mean far above the $45,000 median earned by 90% of workers!'
  ),
  mInference(
    's4-inf-17',
    'The Lucky Streak Myth',
    [
      'During a robotics showcase, a fair coin landed on heads six times in a row.',
      'Half the audience bet heavily on tails for flip seven, insisting tails was "statistically overdue."',
      'Yet each toss remained an independent 50–50 event with no memory of prior flips.',
    ],
    2,
    'What reasoning mistake did the bettors make?',
    'Treating independent events as linked',
    ['Using a weighted double-headed coin', 'Counting only five flips instead of six', 'Ignoring air resistance on coins'],
    'Focus on what Sentence 3 says about whether a fair coin remembers earlier tosses!',
    'Sentence 3 exposes the gambler’s fallacy: independent random events never "owe" a balancing outcome!'
  ),
  mInference(
    's4-inf-18',
    'The Acoustic Ceiling',
    [
      'A historic library replaced its soft wool carpets with sleek marble tile to make cleaning effortless.',
      'Within days, patrons complained that even quiet whispers and chair scrapes echoed painfully across the hall.',
      'Hard, flat stone reflects sound waves repeatedly instead of absorbing their energy like fabric fibers do.',
    ],
    2,
    'What trade-off did the renovation create?',
    'Easier cleaning increased sound reverberation',
    ['Marble tiles shrank the room size', 'Patrons started shouting on purpose', 'Wool carpets created loud echoes'],
    'Connect the material swap in Sentence 1 to the acoustic physics explained in Sentence 3!',
    'Sentence 3 explains why replacing sound-absorbing carpet with reflective marble amplified echoes throughout the hall!'
  ),
  mInference(
    's4-inf-19',
    'The Vanishing Kelp',
    [
      'When sea otters disappeared from a rocky cove, purple sea urchin populations exploded across the seafloor.',
      'The unchecked urchins grazed the towering kelp forest down to bare stone within two seasons.',
      'Once otters were reintroduced, urchin numbers fell and baby kelp fronds began sprouting again.',
    ],
    0,
    'What ecological role did sea otters play in the cove?',
    'Keystone predator protecting the kelp',
    ['Direct fertilizer for kelp roots', 'Competitor chasing away young fish', 'Migrating visitor with no food impact'],
    'Trace the top-down chain reaction starting from Sentence 1 when otters disappeared!',
    'Sentence 1 shows otters kept urchins in check—without that keystone predator, urchins wiped out the kelp!'
  ),
  mInference(
    's4-inf-20',
    'The Quiet Meter',
    [
      'A town offered a cash bonus to any neighborhood that cut peak-evening electricity use by 15%.',
      'Oak Street won the prize, but utility records showed residents had simply shifted laundry and dishwashers to 11:00 PM.',
      'Total weekly kilowatt-hours barely changed, yet the local power plant avoided blackouts during the 6:00 PM crunch.',
    ],
    2,
    'What was the actual grid benefit of Oak Street’s habit shift?',
    'Relieving peak-hour strain on the grid',
    ['Cutting total energy use in half', 'Shutting down appliances all week', 'Eliminating the need for night power'],
    'Look at the two halves of Sentence 3 — what stayed flat versus what problem was solved?',
    'Sentence 3 clarifies that load shifting barely lowered total kWh, yet prevented peak-demand blackouts at 6:00 PM!'
  ),
];

// Cross-Game Root Transfer Bank (24 unseen contextual mysteries — 8 per tier across Tiers 2–4).
// Automatically resurfaces roots practiced in Word Builder 7–14 days earlier inside brand-new stories!
const mRootTransfer = (id, tier, transferRoots, rootLabel, title, before, after, answer, distractors, tip) => ({
  id,
  kind: 'cloze',
  tier,
  transferRoots,
  rootLabel,
  title,
  before,
  after,
  answer,
  options: [answer, ...distractors],
  tip,
});

export const ROOT_TRANSFER_STORIES = [
  // Tier 2 — Everyday Prefixes & Suffixes (un-, re-, pre-, dis-, mis-, -ful, -less, -able)
  mRootTransfer('sd-rt2-un', 2, ['un-'], 'un-', 'Wobbly Log', 'The mossy log over the creek rocked every time Ben stepped on it. Walking across felt too ', ' without holding a branch.', 'unsteady', ['steady', 'fearless', 'cheerful'], 'un- (not) + steady = unsteady (not firm or balanced)!'),
  mRootTransfer('sd-rt2-re', 2, ['re-'], 're-', 'Lost Compass', 'Maya realized her compass had slipped from her pocket somewhere on the trail. She turned around to ', ' her steps back to the oak tree.', 'retrace', ['unfold', 'misplace', 'disappear'], 're- (again) + trace = retrace (follow the path back again)!'),
  mRootTransfer('sd-rt2-pre', 2, ['pre-'], 'pre-', 'Storm Prep', 'Before the winter blizzard arrived, Leo’s family packed flashlights and extra blankets as a smart ', '.', 'precaution', ['replay', 'mistake', 'disbelief'], 'pre- (before) + caution = precaution (care taken ahead of time)!'),
  mRootTransfer('sd-rt2-dis', 2, ['dis-'], 'dis-', 'Stuck Pebble', 'A tiny pebble wedged tightly inside the zipper teeth of Sam’s backpack. He gently wiggled a toothpick to ', ' it.', 'dislodge', ['repack', 'preheat', 'misread'], 'dis- (apart/out) + lodge = dislodge (free something stuck in place)!'),
  mRootTransfer('sd-rt2-mis', 2, ['mis-'], 'mis-', 'Stepping Stones', 'Crossing the slippery brook, Nora took one careless ', ' and splashed her right sneaker into the water.', 'misstep', ['refill', 'preview', 'unwrap'], 'mis- (wrongly) + step = misstep (a wrong or awkward step)!'),
  mRootTransfer('sd-rt2-ful', 2, ['-ful'], '-ful', 'Rainy Day Note', 'Knowing her neighbor had a cold, Ava drew a bright get-well card and brought warm soup — a truly ', ' surprise.', 'thoughtful', ['thoughtless', 'unhappy', 'misplaced'], 'thought + -ful (full of) = thoughtful (full of kindness and care)!'),
  mRootTransfer('sd-rt2-less', 2, ['-less'], '-less', 'Fresh Powder', 'After snow fell silently all night, the mountain meadow stretched ahead completely white and ', '.', 'trackless', ['helpful', 'washable', 'cheerful'], 'track + -less (without) = trackless (untouched, without any footprints)!'),
  mRootTransfer('sd-rt2-able', 2, ['-able'], '-able', 'Rain or Shine', 'Grandpa’s old brass flashlight worked through blizzards, storms, and campouts for twenty years — it was wonderfully ', '.', 'dependable', ['fearless', 'endless', 'careless'], 'depend + -able (able to be) = dependable (reliable when you need it)!'),

  // Tier 3 — Greek & Latin Roots (tele, bio, geo, aqua, port, rupt, micro, audvis)
  mRootTransfer('sd-rt3-tele', 3, ['tele'], 'tele-', 'Live From the Moon', 'Millions of students gathered around classroom screens to watch the live ', ' beamed straight back from the lunar lander.', 'telecast', ['manuscript', 'barometer', 'biography'], 'tele (far) + cast (broadcast) = telecast (a show transmitted from afar)!'),
  mRootTransfer('sd-rt3-bio', 3, ['bio'], 'bio-', 'Thin Shell of Life', 'From deep ocean vents to high mountain forests, every living organism on Earth shares one thin connected layer called the ', '.', 'biosphere', ['thermosphere', 'hemisphere', 'chronometer'], 'bio (life) + sphere = biosphere (the zone of Earth supporting living things)!'),
  mRootTransfer('sd-rt3-geo', 3, ['geo'], 'geo / terr', 'Hidden Cavern', 'Explorers lowered lanterns into the sinkhole and discovered a crystal-clear ', ' river flowing silently beneath the limestone hills.', 'subterranean', ['astronomic', 'photographic', 'audible'], 'sub- (under) + terr (earth) = subterranean (deep underground)!'),
  mRootTransfer('sd-rt3-aqua', 3, ['aqua'], 'aqua / hydr', 'Pond Survey', 'With dip nets and magnifying lenses, the fifth graders cataloged tadpoles, water lilies, and other ', ' life in the marsh.', 'aquatic', ['terrestrial', 'lunar', 'manual'], 'aqua (water) = aquatic (living or growing in water)!'),
  mRootTransfer('sd-rt3-port', 3, ['port'], 'port', 'Mountain Freight', 'Long cargo trains rumble across mountain passes every night to ', ' grain and lumber to coastal harbors.', 'transport', ['interrupt', 'subtract', 'inspect'], 'trans- (across) + port (carry) = transport (carry goods across a distance)!'),
  mRootTransfer('sd-rt3-rupt', 3, ['rupt'], 'rupt', 'Winter Pipe', 'When freezing water expanded inside the basement copper pipe, the sudden pressure caused a ', ' that sprayed across the floor.', 'rupture', ['signature', 'departure', 'structure'], 'rupt (break/burst) = rupture (a sudden break or burst open)!'),
  mRootTransfer('sd-rt3-micro', 3, ['micro'], 'micro-', 'Drop of Pond Water', 'The drop of rainwater looked crystal clear to the naked eye, yet under a lens a single swimming ', ' zipped across the slide.', 'microbe', ['asteroid', 'continent', 'skeleton'], 'micro (tiny) + bio (life) = microbe (a microscopic living organism)!'),
  mRootTransfer('sd-rt3-audvis', 3, ['audvis'], 'scrib / dict', 'Stone Pillar', 'Brushing moss off the ancient granite gatepost, the historian spotted a faint carved ', ' naming the town’s builders.', 'inscription', ['audience', 'visibility', 'pedestrian'], 'in- (into) + script (write) = inscription (words carved or written into stone)!'),

  // Tier 4 — Academic Morphology (chrono, spect, path, duct, ject, sect, nym, gress)
  mRootTransfer('sd-rt4-chrono', 4, ['chrono'], 'chrono', 'Relay Precision', 'Before the eclipse experiment began, all four observatory teams checked atomic time signals to ', ' their cameras to the exact millisecond.', 'synchronize', ['circumvent', 'contradict', 'suspend'], 'syn- (together) + chron (time) = synchronize (match to the exact same time)!'),
  mRootTransfer('sd-rt4-spect', 4, ['spect'], 'spect', 'Two Views of the Ridge', 'Standing at the canyon floor the cliffs felt towering, yet from the summit rim the wider ', ' revealed how small the river really was.', 'perspective', ['obstruction', 'contradiction', 'postscript'], 'per- (through) + spect (look) = perspective (a point of view)!'),
  mRootTransfer('sd-rt4-path', 4, ['path'], 'path', 'Kind Audience', 'Having nervously forgotten his own lines the year before, Marcus listened with a genuinely ', ' nod as the rookie debater paused to regroup.', 'sympathetic', ['apathetic', 'autocratic', 'symbiotic'], 'sym- (together) + path (feeling) = sympathetic (sharing understanding of someone’s feelings)!'),
  mRootTransfer('sd-rt4-duct', 4, ['duct'], 'duct', 'Underground Cables', 'Electricians threaded the fiber-optic lines inside a sealed steel ', ' that led safely beneath the busy avenue.', 'conduit', ['verdict', 'pseudonym', 'barometer'], 'con- (together) + duct (lead) = conduit (a protected channel leading cables or fluid through)!'),
  mRootTransfer('sd-rt4-ject', 4, ['ject'], 'ject', 'Orbital Arc', 'Mission engineers adjusted the probe’s thruster burn by two seconds to curve its ', ' smoothly around Jupiter’s gravity well.', 'trajectory', ['transcript', 'chronology', 'autocracy'], 'tra- (across) + ject (throw) = trajectory (the curved path of a launched object)!'),
  mRootTransfer('sd-rt4-sect', 4, ['sect'], 'sect', 'Forest Survey Line', 'Ecologists stretched a 200-meter measuring tape straight across the meadow to mark a sampling ', ' and count wildflowers every five meters.', 'transect', ['postscript', 'verdict', 'aqueduct'], 'trans- (across) + sect (cut) = transect (a line cutting across a habitat for study)!'),
  mRootTransfer('sd-rt4-nym', 4, ['nym'], 'nym', 'Unsigned Sketch', 'The watercolor donated to the town library bore no signature in the corner — its generous painter chose to remain ', '.', 'anonymous', ['heliocentric', 'abrupt', 'circumspect'], 'an- (without) + onym (name) = anonymous (unnamed)!'),
  mRootTransfer('sd-rt4-gress', 4, ['gress'], 'cede / gress', 'Lightning Then Thunder', 'Because light races nearly a million times faster than sound, the bright flash will always ', ' the rolling thunderclap.', 'precede', ['recede', 'concede', 'digress'], 'pre- (before) + cede (go) = precede (come right before)!'),
];

function pickRootTransferStory(tier, profile, todayKey) {
  if (!profile || tier < 2) return null;
  const dueRoots = getDueTransferRoots(profile, todayKey, 7, 14);
  if (dueRoots.length === 0) return null;

  const wh = profile.wordHistory || {};
  const isUnseen = (st) => !wh[`sd:${st.id}`];

  // 1st priority: unseen story on exact tier matching a due practiced root
  for (const due of dueRoots) {
    const exactUnseen = ROOT_TRANSFER_STORIES.find(
      (st) => st.tier === tier && isUnseen(st) && st.transferRoots.includes(due.root)
    );
    if (exactUnseen) return { story: exactUnseen, matchedRoot: due };
  }
  // 2nd priority: unseen story on adjacent tier (if child promoted during the 7–14 day window)
  for (const due of dueRoots) {
    const adjUnseen = ROOT_TRANSFER_STORIES.find(
      (st) => Math.abs(st.tier - tier) === 1 && isUnseen(st) && st.transferRoots.includes(due.root)
    );
    if (adjUnseen) return { story: adjUnseen, matchedRoot: due };
  }
  return null;
}

export function generateSession(tier = 1, profile = null, skill = null, todayKey = getTodayKey()) {
  const clozeBank = tier === 1 ? TIER1_STORIES : tier === 2 ? TIER2_STORIES : tier === 3 ? TIER3_STORIES : TIER4_STORIES;
  const infBank = tier === 2 ? TIER2_INFERENCE : tier === 3 ? TIER3_INFERENCE : tier === 4 ? TIER4_INFERENCE : [];
  const scopeKey = `story-detective:${tier}`;
  const infScopeKey = `story-detective-inf:${tier}`;
  const recentCloze = getRecentPuzzleSigs(profile, scopeKey);
  const recentInf = getRecentPuzzleSigs(profile, infScopeKey);
  const isRescue = Boolean(skill?.isRescue);
  const transferMatch = pickRootTransferStory(tier, profile, todayKey);
  let chosen = [];

  if (infBank.length > 0) {
    // Tiers 2–4: rich mix of multi-sentence Inference Mysteries (2, or 1 on rescue) + Contextual Cloze stories
    const infCount = isRescue ? 1 : 2;
    const clozeCount = 5 - infCount - (transferMatch ? 1 : 0);
    let pickedInf;
    let pickedCloze;
    if (profile) {
      pickedInf = selectSpacedWords(infBank, profile, infCount, (it) => `sd:${it.id}`, todayKey, recentInf);
      pickedCloze = selectSpacedWords(clozeBank, profile, clozeCount, (it) => `sd:${it.id}`, todayKey, recentCloze);
    } else {
      pickedInf = pickFreshFromPool(infBank, (it) => it.id, recentInf, new Set(), infCount);
      pickedCloze = pickFreshFromPool(clozeBank, (it) => it.id, recentCloze, new Set(), clozeCount);
    }
    // Separate scopes keep the 20-case inference bank fresh across 8 consecutive sessions
    recordRecentPuzzleSigs(profile, infScopeKey, pickedInf.map((it) => it.id), 16);
    recordRecentPuzzleSigs(profile, scopeKey, pickedCloze.map((it) => it.id), 22);

    if (transferMatch) {
      pickedCloze.unshift({
        ...transferMatch.story,
        isRootTransfer: true,
        transferRoot: transferMatch.matchedRoot.root,
        transferDaysAgo: transferMatch.matchedRoot.daysAgo,
      });
    }
    // Interleave nicely so kids alternate between cloze vignettes and multi-sentence Case-File Mysteries
    chosen = [];
    const maxLen = Math.max(pickedCloze.length, pickedInf.length);
    for (let i = 0; i < maxLen; i++) {
      if (pickedCloze[i]) chosen.push(pickedCloze[i]);
      if (pickedInf[i]) chosen.push(pickedInf[i]);
    }
  } else {
    if (profile) {
      chosen = selectSpacedWords(clozeBank, profile, 5, (it) => `sd:${it.id}`, todayKey, recentCloze);
    } else {
      chosen = pickFreshFromPool(clozeBank, (it) => it.id, recentCloze, new Set(), 5);
    }
    recordRecentPuzzleSigs(profile, scopeKey, chosen.map((it) => it.id), 20);
  }

  return chosen.map((item) => {
    const shuffledOptions = shuffle(item.options);
    const isInf = item.kind === 'inference';
    const isTransfer = Boolean(item.isRootTransfer);
    return {
      ...item,
      kind: isInf ? 'inference' : 'cloze',
      subkind: isInf ? 'case-inference' : isTransfer ? 'root-transfer' : 'context-cloze',
      tier,
      sessionDay: todayKey,
      wordKey: `sd:${item.id}`,
      signature: item.id,
      shuffledOptions,
      prompt: isInf
        ? 'Solve the case from the clues!'
        : 'Pick the missing word!',
      speakPrompt: isInf
        ? `${item.title}. ${item.sentences.join(' ')} Question: ${item.question} Choices: ${shuffledOptions.join(', ')}.`
        : `${item.title}. ${item.before} blank ${item.after}. Choices: ${shuffledOptions.join(', ')}.`,
      strategyTip: isInf
        ? item.tip
        : isTransfer
          ? `Look for a familiar Word Builder word part ("${item.rootLabel}") plus the clues right around the blank!`
          : 'Re-read the sentence right before and right after the blank — look for cause, contrast, or action clues!',
      workedSteps: isInf
        ? [
            { label: 'Step 1 · Spot the key evidence sentence', text: `"${item.sentences[item.evidenceIdx]}"` },
            { label: 'Step 2 · Draw the conclusion', text: `${item.evidenceNote} Answer: ${item.answer}.` },
          ]
        : [
            { label: isTransfer ? `Step 1 · Recall "${item.rootLabel}" from Word Builder` : 'Step 1 · Use the context clue', text: item.tip },
            { label: 'Step 2 · Fit it smoothly', text: `Placing "${item.answer}" makes the whole passage make crisp sense!` },
          ],
      teachBack: isInf
        ? `Retell the "${item.title}" mystery at dinner and ask someone which single clue proved "${item.answer}"!`
        : isTransfer
          ? `Explain how the word part "${item.rootLabel}" helped you unlock "${item.answer}" in "${item.title}"!`
          : `Explain why "${item.answer}" fit the "${item.title}" story better than the other choices!`,
    };
  });
}

export function renderRound(container, round, callbacks) {
  let solved = false;
  let hadMistake = false;

  const wrap = document.createElement('div');
  wrap.style.display = 'flex';
  wrap.style.flexDirection = 'column';
  wrap.style.alignItems = 'center';
  wrap.style.gap = '18px';
  wrap.style.width = '100%';

  const card = document.createElement('div');
  card.className = `story-page-card ${round.kind === 'inference' ? 'is-case-file' : ''}`;

  if (round.kind === 'inference') {
    card.innerHTML = `
      <div class="sd-case-head">
        <span class="game-pillar-tag wordcraft">🔎 ${round.title}</span>
        <span class="sd-evidence-pill" id="sd-ev-pill" hidden>★ Key Evidence</span>
      </div>
      <p class="story-body sd-case-body">
        ${round.sentences
          .map((s, idx) => `<span class="sd-sentence" data-sidx="${idx}">${s}</span>`)
          .join(' ')}
      </p>
      <div class="sd-question-box">${round.question}</div>
    `;
  } else {
    card.innerHTML = `
      <div class="sd-case-head">
        <span class="game-pillar-tag wordcraft">${round.title}</span>
        ${round.isRootTransfer ? `<span class="sd-transfer-pill" title="Resurfaced from Word Builder">🔗 Root Recall</span>` : ''}
      </div>
      <p class="story-body">
        ${round.before}<span class="inline-blank" id="sd-blank">______</span>${round.after}
      </p>
    `;
  }

  const grid = document.createElement('div');
  grid.className = 'choice-grid';
  const showChoiceAudio = Boolean(callbacks.profile?.readAloud || round.tier === 1);

  round.shuffledOptions.forEach((opt) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'choice-btn';
    btn.textContent = opt;
    btn.addEventListener('click', () => {
      if (solved) return;
      if (opt === round.answer) {
        solved = true;
        btn.classList.add('is-correct');
        if (round.kind === 'inference') {
          const evSpan = card.querySelector(`[data-sidx="${round.evidenceIdx}"]`);
          if (evSpan) {
            evSpan.classList.remove('is-clue-nudge');
            evSpan.classList.add('is-evidence');
          }
          const evPill = card.querySelector('#sd-ev-pill');
          if (evPill) evPill.hidden = false;
        } else {
          const blank = card.querySelector('#sd-blank');
          if (blank) {
            blank.textContent = opt;
            blank.classList.add('filled-answer');
          }
        }
        if (callbacks.profile) {
          // 2-recall mastery rule for recognition MCQ (Box 2 / +3d on 1st clean -> Box 3 / +7d on 2nd)
          recordWordAttempt(callbacks.profile, round.wordKey, !hadMistake, round.sessionDay, { constructed: false });
          if (round.isRootTransfer && round.transferRoot) {
            markRootTransferred(callbacks.profile, round.transferRoot, round.sessionDay);
          }
        }
        const isStoryReveal = round.kind === 'inference' || Boolean(round.isRootTransfer);
        const winText =
          round.kind === 'inference'
            ? round.evidenceNote
            : round.isRootTransfer
              ? `Root Recall! ${round.tip}`
              : `"${opt}" fits!`;
        callbacks.onCorrect(!hadMistake, winText, {
          subtype: round.subkind,
          teachBack: round.teachBack,
          reveal: isStoryReveal,
        });
      } else {
        hadMistake = true;
        btn.classList.add('is-wrong');
        btn.disabled = true;
        if (round.kind === 'inference') {
          const evSpan = card.querySelector(`[data-sidx="${round.evidenceIdx}"]`);
          if (evSpan) evSpan.classList.add('is-clue-nudge');
          callbacks.onRetry(`Not "${opt}" — re-read the glowing clue above!`);
        } else if (round.isRootTransfer) {
          callbacks.onRetry(`Check which choice uses your "${round.rootLabel}" word part!`);
        } else {
          callbacks.onRetry(`Re-read with "${opt}" in the blank — does it fit the story?`);
        }
      }
    });

    if (showChoiceAudio) {
      const pair = document.createElement('div');
      pair.className = 'choice-audio-pair';
      const hearBtn = document.createElement('button');
      hearBtn.type = 'button';
      hearBtn.className = 'choice-hear-btn';
      hearBtn.innerHTML = UI_ICONS.listen;
      hearBtn.setAttribute('aria-label', `Hear "${opt}"`);
      hearBtn.title = `Hear "${opt}"`;
      hearBtn.addEventListener('click', () => speakText(opt, true));
      pair.appendChild(btn);
      pair.appendChild(hearBtn);
      grid.appendChild(pair);
    } else {
      grid.appendChild(btn);
    }
  });

  wrap.appendChild(card);
  wrap.appendChild(grid);
  container.appendChild(wrap);
}
