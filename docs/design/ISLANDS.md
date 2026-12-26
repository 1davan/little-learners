# Dino Island and Snow Island: ten new games

For one real girl aged 2. Topics come from the Marble skill map (`meta.js` has the ids), chosen from skills the first 28 games don't teach. The map is written for ages 3 to 5, so every game here is the first, simplest taste of its skill.

## Rules for all ten (these override anything below)

1. **She does it.** Her finger does the digging, strumming, rolling, melting. A tap never plays out a whole job for her. The more she moves, the more happens. Hints only show.
2. **Something to touch within 1.5 s** of every round, and never 2 s with nothing to do. The next round is already on screen while the last payoff plays. Nobody walks in from far away.
3. **She knows what to do without words.** The thing to touch is the biggest, clearest, nearest thing. The first time each action appears, a hand shows it on the real object (`fx.ghostPath`), then again if she is stuck for 8 s. Prompts are 2 to 5 plain words that say the action ("Rub the ice!").
4. **Close camera.** What she works on fills 40 to 60% of the height. Everything she needs is fully on screen, clear of the caption and corner buttons, at 1366x768, 1280x800 and 1920x1080.
5. **No fail state.** A wrong choice gets a small, kind reaction from the object itself (`redirect`), then it is easier. Never a buzzer.
6. **Three levels** (`this.level` 0..2). Level 1 is pure doing, with nothing to get wrong. Level 2 adds a choice of two. Level 3 adds a choice of three, or a second step. Five or six short rounds each, 15 to 25 s a round.
7. **Her work stays** and is the finale (`creationView`, `creationObjects`), pokeable.
8. **Calm.** One material sound per action, no boings, one celebration at a time.
9. **Nothing clips, floats, sinks, pops or teleports.**
10. **Runs on a tablet.** Aim for under 250 draw calls and 350k triangles in view. No per-frame allocation. Big textures she draws into: 512 square at most.

---

## Dino Island (`dino`)

Warm, leafy and soft: ferns, round rocks, a friendly volcano in the distance. Nobody is scary. No hunting, no teeth-baring.
Looks: L1 bright morning, L2 golden afternoon, L3 blue evening with fireflies.

### 1. `dig`: Dino dig
**Rub the sand away, find the bones, build the dinosaur.**
- **Loop.** A big tray of sand fills the lower screen, with a skeleton frame standing behind it. She rubs: the sand parts under her finger (a mask she paints into, with a soft crumbly rim) and a bone shows. When about 60% of it is clear, the bone pops free into her reach. She drags it to its place on the frame, marked by a pale shape, and it clicks in.
- **L1:** one bone at a time, 5 big bones (head, back, tail, front leg, back leg), one obvious place each. **L2:** two bones per dig, so she picks the matching place from two. **L3:** other things are buried too (a shell, a boot, a ball). Bones go on the frame, other things go in the bucket.
- **Payoff.** The last bone in: the skeleton gives a little shake, the dinosaur's skin fades up over it, and it wakes, blinks, and nuzzles toward her finger. A different dinosaur each level. She can stroke it in the finale.
- **Care.** Rubbing must feel lovely: sand follows the finger exactly with no lag, and small grains slide off. Never require perfect clearing.

### 2. `music`: Music corner
**Four real instruments. She picks one, plays it, and builds her own song from loops.** The parent asked for this in detail, so it is the star of the ten. It is a playroom first and a lesson second.

What the parent said: "Playing real instruments, pick whatever one she wants to play, and she can play them. She can make music: the screen has 4 instruments, she can make a loop with one, to a beat, and make a song with them. All instruments on the screen, can select 1 in focus, and then switch to the others." And: "even a game like strumming a guitar."

- **The stage.** A cosy little bandstand with four instruments, **always all visible**: **guitar, piano, drums, xylophone**. Tap one and it glides forward to fill most of the screen, ready to play; the other three stay in a row along the edge, still whole and recognisable, and one tap swaps them. No menus, no back button. A friend sits by each one.
- **Playing.** Each is played the way the real thing is, with multi-touch and under 20 ms from touch to sound:
  - **Guitar:** six thick strings she drags across to strum or taps to pluck. Each string visibly wobbles and settles. Faster is louder. Three chord pads (C, F, G).
  - **Piano:** eight big white keys plus their black keys, which press down under her fingers; sliding along the keys plays them.
  - **Drums:** kick, snare, two toms, hi-hat and cymbal, each a big target; skins dent and cymbals swing.
  - **Xylophone:** eight rainbow bars, long to short; a mallet follows her finger and she can run it along the bars.
- **Real sound.** Existing samples where they are good (`app/assets/sfx` has bells and drums); otherwise careful synthesis rendered to buffers at load (Karplus-Strong nylon guitar; a warm piano with several partials and hammer noise; struck-wood xylophone). It must sound like the instrument, not like a beeper. Listen by rendering to a file and checking level, decay and tuning.
- **Always in tune.** Everything shares one key (C major, pentatonic where notes could clash; the piano's black keys play the nearest note that fits). Nothing she can press sounds wrong.
- **Loops: the big idea, kept simple enough for 2.**
  - A soft beat plays, shown by a ring of 8 lights running round a big round **loop button** by the instrument in front.
  - She taps the button (a red dot), plays for one lap of the ring (8 beats at about 84 bpm), and it loops on its own. Her notes snap gently to the nearest eighth so it always grooves. If she plays nothing, nothing is recorded and the dot waits for her first note, so the lap begins **when she starts playing**.
  - The looping instrument's friend plays it, repeating her notes exactly (strings wobble, keys press). She switches to another instrument and adds a loop. All four together is her song.
  - Tap a looping friend to hush or bring back that part. Recording again replaces that part. Never more than those two controls.
  - She can play freely over the top at any time. It never locks, and never plays anything she did not play, apart from the soft beat.
- **Levels.** L1: play all four, with no loop button for the first minute, then it appears with one clear hand demo. L2: the loop button from the start, with a gentle suggestion each time ("Now add drums!") that she can ignore. L3: the same plus three beats to choose from (walking, dancing, sleepy) shown as three little animals.
- **Finale and keeping.** After she has layered instruments, or when she taps the big star, everyone plays her song while she pokes and strums along. **The song is saved** (the last six, as notes, in `store`), each as a record with a picture of its instruments on a shelf in the corner. Tap a record to hear it again and add to it.
- **Rounds do not apply.** Override the round flow cleanly: no timer pushes her out, and the session ends only by the star or the home button.
- **Files:** `music.js`, `music-*.js`, `music-icon.js`, `tools/blender/creatures/prop_music.py`. The band game (`band*.js`, `prop_bandkit.py`) has drum models and sounds to learn from.

### 3. `hatch`: One more egg
**Eggs hatch one at a time, and there is always one more.**
- **Loop.** A nest with speckled eggs. She rubs an egg to warm it (it glows and wiggles more the more she rubs), then taps to crack it: 3 taps, each opening a visible crack. A baby dinosaur pops its head out wearing the shell, and hops to the row of babies. A number card flips and dots light: "Two! One more... three!"
- **L1:** hatch 1 to 5, one more each round, babies stay in the row. **L2:** the mummy asks for 2, 3 or 4 eggs with dots and a number, and she drags that many from the basket into the nest (the nest has that many hollows; extras roll gently back). **L3:** two nests, she taps the one with the asked-for number (1 to 5, arranged like dice), then hatches them.
- **Payoff.** Each baby is a little different (colour, sleepy, sneezy, shell stuck on its foot). The finale is every baby she hatched, cuddled up to Mummy. Poke one and it squeaks.

### 4. `tracks`: Follow the footprints
**Trace the footprints with a finger to find out who made them.**
- **Loop.** A path of footprints crosses soft mud or sand from her side of the screen to a big leafy bush. Pip stands at the first print. She drags along the path; each print fills with colour as she passes and Pip trots along just behind her finger. At the bush, she pulls the leaves aside and finds who it was. The tolerance is wide (about 1.2 units), lifting her finger never loses progress, and any print can be the next one within reach.
- **Paths** build early writing strokes. **L1:** straight across, straight down, a gentle hill. **L2:** wave, zigzag, half circle. **L3:** loop, spiral, and a match: "Whose feet?" with a big footprint and two or three dinosaurs to choose from.
- **Payoff.** The hidden animal pops up, does its own silly walk along the path she drew, leaving its prints, and joins the friends. The path colours stay on the ground, so the finale is a picture of all her lines.

### 5. `volcano`: Sleepy volcano
**A small grumpy volcano needs help to calm down.** The only game whose reward is getting quieter.
- **The volcano** is a character: a round, chubby hill with a face and a little lava hair-tuft. Grumpy: red cheeks, puffing, wobbling. Calm: soft pink, sleepy eyes, tiny smoke hearts. Never frightening: no explosion, only burps and puffs.
- **Breathing.** A big soft bubble sits in front. **Press and hold: it grows (breathe in). Let go: it shrinks (breathe out)** and the volcano sighs with it. Any length of hold counts. A slower breath calms more. The real breathing sound is soft air, about 3 s in and 3 s out.
- **L1:** three breaths, then stroke his side until he yawns. **L2:** he has a reason (hot, thirsty, lonely). Two pictures, she picks what helps: cool rain, a drink, a hug from a friend. Then one breath. **L3:** a bedtime routine: breathe, a drink, tuck in with a leaf blanket, turn the stars on one by one with taps, each star a note of a lullaby.
- **Payoff.** Each round the whole scene gets softer: the light dims slightly, the music softens. The finale is quiet (`quietEnding`): he sleeps, puffing hearts that she can pop.

---

## Snow Island (`snow`)

Bright, clean snow with blue-violet shade, never plain white. Pine trees, an igloo, ice, warm lamplight for contrast.
Looks: L1 sunny snow, L2 pink sunset, L3 night with northern lights.

### 6. `snowman`: Snow friends
**Roll a snowball and watch it grow, then build a snowman.**
- **Loop.** She drags a small snowball over the snow: it rolls under her finger (real rolling, matched to distance), grows, and leaves a track. At its size it plops into place on the stack (she drops it there). Big, then middle, then small. Then a tray of parts: eyes, carrot, scarf, hat, stick arms.
- **L1:** each ball stops growing at the right size, and the place is obvious. Parts go on anywhere near their spot. **L2:** three finished balls of different sizes: "Big one first!" She stacks big, middle, small. A wrong one wobbles and slides back. **L3:** snow families: a daddy, a mummy and a baby snowman; match the big, middle and small hat and scarf to each one. Taller and shorter are named.
- **Payoff.** With its face on, the snowman blinks alive and copies what she does (she pokes left, he waves left). All her snowmen stand together at the end, each as she dressed it.

### 7. `melt`: Ice rescue
**Something is stuck in the ice. Warm it up and set it free.**
- **Loop.** A big clear block of ice with a friend or toy visible inside. She drags a warm little sun (a character) over it, or rubs with her finger: ice thins where she is, drips run down, a puddle grows, and the block really shrinks. When it's thin, it cracks open and the friend shakes off the water.
- **L1:** melt five different things free (a duck, a ball, the fox's mitten, a fish toy, a baby seal). **L2:** hot or cold: which one melts ice? Pick from two (a sun or an ice cube; a cup of cocoa or a snowball). **L3:** both ways: pour juice into moulds, drag the snow cloud over to freeze it into ice lollies, and hand each friend one; then melt a frozen gate to reach them.
- **Payoff.** The freed friend hugs the sun. Friends stay on the bank, drying by a little fire. The puddle stays and splashes when poked.

### 8. `shop`: Penguin shop
**A real little shop: find it, beep it, pay for it.**
- **Loop.** A cosy shop counter with shelves behind, and Penguin at the till. A picture list hangs in the corner of the counter (big pictures, 1 to 3 things). She drags each thing from the shelf over the scanner: **beep**, and it slides into the bag. The list picture gets a tick. Then she pays: one coin into the slot for each thing, **clink**. The drawer pops open and the customer gets the bag.
- **L1:** one or two things, then one coin. Only things on the list are at the front. **L2:** two or three things from six on the shelf; one coin each, counted. **L3:** the list shows for 3 s, then turns over (tap it to peek any time), and she pays the number of coins on the price card (1 to 5).
- **Payoff.** The customer (a different friend each round) opens the bag and uses the thing at once: puts on the hat, bites the apple. The shop fills with happy customers, and each keeps what she sold them.
- **Things to sell** come from the word models (`prop_word_*`): apple, bread, milk, banana, ball, teddy, hat, book, fish, cake.

### 9. `weather`: Weather maker
**She makes the weather with her finger, and the little world answers.**
- **The stage.** A small round toy hill with a friend, a house, a washing line, a tree, a flower and a pond. Big weather friends float above: Sun, Cloud, Wind, Snow.
- **Each weather is its own gesture.** Rub the cloud: it rains, more rubbing gives more rain, puddles fill, the flower drinks and grows. Swipe the wind: leaves, washing and a kite blow the way she swiped. Pull the sun up the sky: puddles dry, the snow melts, the friend puts on sunglasses. Shake the snow cloud: snow settles on every roof and the friend catches a flake on the tongue.
- **L1:** play with one weather per round, then all four together. **L2:** the hill needs something: "The flower is thirsty!" Choose from two weathers. **L3:** the weather comes first (it starts raining) and the friend needs the right thing from three: umbrella and boots, sunhat, scarf and mittens, or a kite.
- **Payoff.** The friend plays in what she made: jumps in the puddles, flies the kite, slides on the snow. Rain then sun gives a rainbow. The finale is all her weathers on the hill at once, free to play with.

### 10. `night`: Goodnight animals
**Shine the torch, find who's there, take them home to bed.**
- **Loop.** A soft blue night, dark but always readable (never black, never scary). Her finger moves a warm pool of light. Two eyes blink in the dark; when the light finds them, the animal is there, yawning. She drags it (it stays lit) to its home, which glows gently: a penguin to its huddle, a fox to its den, a bear to its cave, a seal to its ice hole, a bunny to its burrow, an owl to its tree. It snuggles in, and a small lamp goes on over the door.
- **L1:** one animal and its home, 5 rounds, with each home the only one lit. **L2:** two or three homes, and she picks the right one. **L3:** who's awake? The owl, the fox and the hedgehog wake up at night while the others sleep: put the sleepy ones to bed and tap the wide-awake ones to go and play.
- **Payoff.** The village fills with little lamps, one for each friend she put to bed. The finale is quiet: poke a window and hear a tiny snore.

---

## Ready-made parts

- **Dinosaurs** (`makeAnimal(kind)`): `rex`, `trike` (triceratops), `stego`, `longneck`, and `dinobaby` (takes a body colour).
- **Snow animals:** `penguin`, `polarbear`, `seal`, `fox`, `owl`.
- **Word models:** `propModel('prop_word_<id>', { size })`, about 320 of them (`lessons/words-list.js`).
- **Friends:** pip, bear, bunny, cat, frog, hedgehog, elephant, monkey, cow, pig, sheep, horse, hen, chick, duck, gull, crab.
