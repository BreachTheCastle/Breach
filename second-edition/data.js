/* Brightheart second edition: rules and Moves. Built from the second-edition rules doc. */
window.BH2E = {
 "version": "2E preview 0.9",
 "rules": [
  {
   "title": "How the new Brightheart plays",
   "md": "Brightheart now runs on narrative dice: you build a pool from your Stat and training, the Oracle adds danger dice, and the symbols left over tell you if you succeed and what else happens. Your only personal resources are **Wounds** (each with an Injury) and **Conditions**.\n\n- **One roll for everything:** Stat dice + training upgrades + personality help, against the Oracle's Difficulty dice. Success or failure, no partial results.\n- **Side effects come from the dice:** Advantage and Triumph are good for you. Threat and Despair are what the Oracle spends to make things worse, so everyone can see when a soft or hard Move happens.\n- **#Players roll, enemies don't:** each round the Oracle warns what every enemy is about to do. The #Players plan and act in any order, and whatever they didn't stop lands at the end of the round. Dangers that run on time, like a collapsing bridge, get a **Clock**.\n- **Two tracks:** 4 Wound boxes, each with an Injury rolled from the attack that caused it (first aid can Patch it to make it smaller), and one list of Conditions. A 5th Wound means *Face Death*. No HP, Hope, Fear, Stress, Debilities, Afflictions, Burdens or Banes.\n- **Flat ᴅᴍɢ:** nobody rolls for ᴅᴍɢ. Armor stops it by spending Uses whose tag matches the attack.\n- **Turns:** 1 Action and 1 Maneuver each round. You can trade your Action for a second Maneuver, but never take more than 2.\n- **Levels 1 to 10:** a class table like D&D, where every level gives your class something of its own. The Warrior is the first class rebuilt.\n\nEverything removed moves to the **Archive** page and an archive file in the repository, so nothing is lost.\n"
  },
  {
   "title": "The dice",
   "md": "Brightheart uses narrative dice. You roll a pool of six kinds of dice, cancel opposing symbols, and read what is left. Every die and symbol has its own mark, drawn for Brightheart, and the sheet and roller show the mark wherever the die or symbol matters.\n\n| Mark | Die | Color and size | Where it comes from |\n| --- | --- | --- | --- |\n| {die:ability} | **Ability** | green d8 | 1 per point in the Stat you roll |\n| {die:proficiency} | **Proficiency** | yellow d12 | an Ability die upgraded by training |\n| {die:boost} | **Boost** | blue d6 | a fitting personality word, help, aiming, good gear, a clever plan |\n| {die:difficulty} | **Difficulty** | purple d8 | the Oracle's difficulty |\n| {die:challenge} | **Challenge** | red d12 | a Difficulty die upgraded by a strong foe |\n| {die:setback} | **Setback** | black d6 | cover, Conditions, Injuries, bad odds |\n\n### The symbols\n\n| Mark | Symbol | What it means | Cancels |\n| --- | --- | --- | --- |\n| ✦ | **Success** | You need at least 1 left over to succeed | Failure |\n| ✕ | **Failure** | Cancels Successes | Success |\n| ☀ | **Advantage** | Something good on the side, even on a failure | Threat |\n| ☾ | **Threat** | Something bad on the side, even on a success | Advantage |\n| ♔ | **Triumph** | Counts as a Success, and something great happens. Never cancelled | none |\n| ☠ | **Despair** | Counts as a Failure, and something terrible happens. Never cancelled | none |\n\n\n### Building a pool\n\n1. **Stat and training:** compare the Stat you're using (1 to 5) with the rank of a training word that fits (0 to 5). Roll Ability dice equal to the higher number, then upgrade Ability dice to Proficiency dice equal to the lower number.\n2. **Personality:** if one of your personality words fits, add 1 Boost die.\n3. **Help and harm:** help, aiming or a good plan adds Boost dice. Cover, Conditions and Injuries add Setback dice. They don't cancel each other; you roll them all.\n4. **Difficulty:** the Oracle adds Difficulty dice: Simple 0, Easy 1, Average 2, Hard 3, Daunting 4, Formidable 5. Something trivial needs no roll.\n5. **Upgrades from danger:** a strong foe upgrades Difficulty dice to Challenge dice.\n\nRoll everything at once. You roll the Oracle's dice too.\n\n*Example: a Warrior with Brawn 3 and Swordplay 2 attacks a bandit. Three dice from Brawn, two upgraded by Swordplay: 2 Proficiency + 1 Ability. Stubborn fits holding the line, so add 1 Boost. The bandit wears mail: Average (2 Difficulty) plus 1 Setback.*\n\nIf you have to upgrade but no Ability die is left, add an Ability die instead. The same goes for Difficulty dice. A downgrade turns a Proficiency into an Ability, or a Challenge into a Difficulty.\n\n**Opposed rolls:** when you act against a #Nonplayer who resists with skill, like lying to a sharp-eyed captain, the Oracle sets the Difficulty from that #Nonplayer's Rank: Average, upgraded once for an Elite and twice for a #Boss (see Enemies).\n\n### Rolling with ordinary dice\n\nThe Roll tab reads the symbols for you. To roll at the table without special dice, use a normal die of the right size and read this table.\n\n| Face | {die:ability} d8 | {die:proficiency} d12 | {die:boost} d6 | {die:difficulty} d8 | {die:challenge} d12 | {die:setback} d6 |\n| --- | --- | --- | --- | --- | --- | --- |\n| 1 | blank | blank | blank | blank | blank | blank |\n| 2 | ✦ | ✦ | blank | ✕ | ✕ | blank |\n| 3 | ✦ | ✦ | ✦ | ✕✕ | ✕ | ✕ |\n| 4 | ✦✦ | ✦✦ | ✦☀ | ☾ | ✕✕ | ✕ |\n| 5 | ☀ | ✦✦ | ☀☀ | ☾ | ✕✕ | ☾ |\n| 6 | ☀ | ☀ | ☀ | ☾ | ☾ | ☾ |\n| 7 | ✦☀ | ✦☀ |  | ☾☾ | ☾ |  |\n| 8 | ☀☀ | ✦☀ |  | ✕☾ | ✕☾ |  |\n| 9 |  | ✦☀ |  |  | ✕☾ |  |\n| 10 |  | ☀☀ |  |  | ☾☾ |  |\n| 11 |  | ☀☀ |  |  | ☾☾ |  |\n| 12 |  | ♔ Triumph |  |  | ☠ Despair |  |\n"
  },
  {
   "title": "Stats",
   "md": "You have six **Stats**. A Stat is *how* you act, not what you're good at. Each is rated 1 to 5, and each point is one Ability die.\n\n| Stat | Use it when you |\n| --- | --- |\n| **Brawn** | lean on raw strength and toughness: fight up close, lift, break, carry, endure |\n| **Agility** | rely on reflexes, balance and a steady hand: shoot, dodge, climb, ride, steer |\n| **Intellect** | think it through: recall lore, reason, work out how something works, tend a wound |\n| **Cunning** | use street smarts: improvise, lie, cheat, read people, spot a trap |\n| **Willpower** | dig deep: keep focus, endure pain, resist fear, magic, temptation or threats |\n| **Presence** | win people over: charm, lead, bargain, command a room |\n\nThe same deed can use different Stats. Breaking down a door is Brawn; picking its lock is Agility; tricking the guard into opening it is Cunning. You say how you do it, and the Oracle names the Stat.\n\n**At creation:** your class's **Key Stat** starts at 3. Put 2, 2, 2, 1 and 1 in the other five. No Stat starts above 3.\n\n**Maximum:** 5. Stats rise only from Advancements (see Levels). Your Stats never change how many Wounds you have.\n\n**Old stats:** STR and VIG become Brawn, AGI and FIN become Agility, KNO becomes Intellect, PRE becomes Presence, and dirty or sneaky uses of FIN become Cunning. INS splits: nerve and resolve become Willpower, and reading people or noticing danger becomes Cunning. Each class names a Key Stat, as before."
  },
  {
   "title": "Personality and training",
   "md": "Personality and training are short words you write yourself, and they are where your extra dice come from. **Training replaces Knacks**, and the old Knack examples become the word lists below.\n\n- **Personality:** three adjectives, like Stubborn, Charming or Reckless. When one fits how you act, add 1 Boost die. Only one per roll.\n- **Training:** words for what you've learned, each with a rank from 1 to 5, like Swordplay 2, Haggle 1 or Tracking 1. When one fits, use its rank as the training number when you build the pool. Only one per roll.\n\n**Does it fit?** You say why the word fits and the Oracle has the last word. Keep training words narrow: Swordplay fits sword fights, not every fight. Personality words can be flaws too, and the Oracle can say a word works against you and add a Setback die instead.\n\n**At creation:** pick three personality words. Pick three training words and set their ranks to 2, 1 and 1. Your class suggests training words. Your Ancestry is part of who you are, not a word you roll.\n\n### Word lists\n\nThese come from the old Knack examples. Use them as they are, change them, or write your own.\n\n- **Personality words:** Affable, Battle-Hardened, Bookworm, Charming, Cowardly, Friend to All, Helpful, Intimidating, Lone Wolf, Loyal, Observant, Prankster, Silver-Tongued, Stubborn to a Fault, Survivor, Young and Naive.\n- **Mottos as personality:** Catch Me If You Can, Fake It Till You Make It, First Time's the Charm, Hold the Line, I Won't Let You Down, I've Got Your Back, Knowledge Is Power, Nature's Friend, Never Again, No One Left Behind, Pick on Someone Your Own Size, The Show Must Go On, This Is Not a Negotiation, Wolf in Sheep's Clothing.\n- **Training from a background:** Artisan, Assassin, Bandit, Blacksmith, Bodyguard, Bounty Hunter, Royal Chef, Circus Performer, Con Artist, Curator, Field Medic, Gamekeeper, Gladiator, Gossipmonger, Hermit, High Priestess, Librarian, Magician, Merchant, Miner, Noble, Pirate, Politician, Revolutionary, Sailor, Scholar, Sellsword, Sheriff, Soldier, Squire, Storyteller, Teacher, Thief, Urchin, Wilderness Guide, Wizard's Apprentice, World Traveler.\n- **Training from a skill:** Acrobat, Animal Whisperer, Barter, Daredevil, Deadly Aim, Disguise, Fast Learner, Gambler, Incredible Strength, Liar, Light Feet, Magical History, Mapmaker, Mender, Navigator, Negotiator, Photographic Memory, Quick Hands, Repair, Scavenger, Sharpshooter, Strategist, Survivalist, Tinkerer, Tracker.\n- **Training from where you grew up:** raised by bounty hunters, devout people, forest dryads, miners, nomads, peaceful farmers, retired heroes, tough sailors or a street gang, or in the deep tunnels. It fits when you deal with people or places like them.\n\n**Old Knacks elsewhere:** anything that counted as a Knack (Artistic Skill, Crafting Trade, Cunning Skills) now counts as a training word at rank 1. An effect that gave a +1 Knack gives a training word at rank 1 while it lasts.\n\n**Growing:** every Level adds 1 rank to a training word or gives you a new word at rank 1. Ranks max at 5. You can rewrite a personality word when your character changes, at the end of a Session.\n\nTwo Conditions shut these off: **Ashamed** stops personality and **Afraid** stops training.\n"
  },
  {
   "title": "Wounds and Injuries",
   "md": "Every #Player has **4 Wound boxes**, and that never goes up. A Wound can be a cut, a broken rib, a burn or a frostbitten hand, and the Oracle describes it.\n\n**Taking Wounds:** ᴅᴍɢ is flat, and nobody rolls for it. A hit marks Wounds equal to the weapon's ᴅᴍɢ: most weapons deal ᴅᴍɢ 1 and heavy ones deal ᴅᴍɢ 2. Extra Successes don't add ᴅᴍɢ. Triumph, Despair and some weapon qualities can add 1. Taking a Condition you already have marks 1 Wound instead.\n\n**Armor:** Toughness and Defense are gone, and armor no longer adds Setback dice. Instead, every armor and shield has **Uses** and lists the tags it protects against, like #Blunt, #Slash, #Pierce, #Fire or #Cold. When an attack hits you, spend **1 Use** of an armor whose tag matches the attack's tag to **stop 1 ᴅᴍɢ**. Spend more Uses to stop more. Armor with no Uses left stops nothing until it's repaired, as the site's armor rules already say. Enemies' armor works the same way.\n\n**Your last box:** when you'd mark a **5th Wound**, you mark nothing more. You're out of the fight and make the *Face Death* Move.\n\n### Injuries\n\nEvery Wound you mark comes with an **Injury**, written beside that Wound box. This replaces Debilities. You don't pick it: **the attack's tag picks the table, a d6 picks the Injury, and the Wound box you just filled sets how bad it is.** If you roll an Injury you already have, take the next one down the table. An attack with none of these tags uses the nearest table, and the Oracle says which.\n\n| Wound box | Severity | Effect |\n| --- | --- | --- |\n| 1st | **Minor** | Add 1 Setback die to rolls with the Injury's Stat. |\n| 2nd | **Serious** | As Minor, and you also suffer the Injury's drawback. |\n| 3rd | **Grave** | Add 2 Setback dice to rolls with the Injury's Stat, and you suffer its drawback. |\n| 4th | **Critical** | As Grave, and the Injury stays after its Wound heals, until you Enjoy Downtime. |\n\n### First aid: Patch Up\n\nYou can make an Injury smaller long before it heals. Pull out the arrow, bind the gash, cauterize the cut, splint the arm, or shake your head until it stops spinning: say how. That's the **Patch Up** Maneuver (see Combat).\n\nA **Patched** Injury:\n\n- adds only **1 Setback die** to its Stat, whatever its Wound box says,\n- and its **drawback stops**. A drawback that already happened, like dropping your weapon or falling Prone, isn't undone.\n\nIt doesn't heal. The Wound stays marked, the Injury stays written beside it, and a Critical Injury still lasts until Downtime. Clearing it still takes *Tend Wounds*, a Bond, *Make Camp* or *Enjoy Downtime*. Each Injury can be Patched once, and a Minor Injury is already as small as patching can make it.\n\n- **In a fight:** patching a #Companion within #Touch is a Maneuver. Patching yourself takes your **Action**, unless you spend 1 Use of Medicine, which makes it a Maneuver. No roll.\n- **Outside a fight:** a few quiet minutes patch every Injury in the group. No roll and no Maneuvers.\n\n**#Slash**\n\n| d6 | Injury | Stat | Drawback |\n| --- | --- | --- | --- |\n| 1 | Gashed Hand | Agility | You drop what that hand holds. |\n| 2 | Cut Brow | Cunning | Blood in your eyes: you can't attack farther than #Room. |\n| 3 | Slashed Thigh | Agility | Your Move Maneuver only reaches #Step. |\n| 4 | Torn Shoulder | Brawn | You can't use #Two-Handed weapons. |\n| 5 | Opened Side | Willpower | You take Exhausted. |\n| 6 | Laid Open | Brawn | You can't Take a Breather until it's Patched or Tended. |\n\n**#Pierce**\n\n| d6 | Injury | Stat | Drawback |\n| --- | --- | --- | --- |\n| 1 | Stuck Arm | Agility | No ranged attacks until it's Patched (you pull it out). |\n| 2 | Pierced Lung | Willpower | You take Exhausted. |\n| 3 | Spiked Foot | Agility | You fall Prone. |\n| 4 | Shot Hand | Agility | You drop what that hand holds. |\n| 5 | Gut Wound | Brawn | You can't Take a Breather until it's Patched or Tended. |\n| 6 | Eye Wound | Cunning | You can't attack farther than #Room. |\n\n**#Blunt**\n\n| d6 | Injury | Stat | Drawback |\n| --- | --- | --- | --- |\n| 1 | Ringing Head | Intellect | You lose your next Maneuver. |\n| 2 | Cracked Ribs | Brawn | You take Exhausted. |\n| 3 | Broken Fingers | Agility | You drop what that hand holds. |\n| 4 | Knocked Flat | Agility | You fall Prone. |\n| 5 | Crushed Knee | Agility | Your Move Maneuver only reaches #Step. |\n| 6 | Concussed | Cunning | You take Unprepared until the Scene ends. |\n\n**#Fire**\n\n| d6 | Injury | Stat | Drawback |\n| --- | --- | --- | --- |\n| 1 | Singed Hands | Agility | You drop what you hold. |\n| 2 | Choking Smoke | Willpower | You take Exhausted. |\n| 3 | Burned Face | Presence | You take Ashamed. |\n| 4 | Scorched Pack | Intellect | One item you carry loses all its Uses. |\n| 5 | Blistered Skin | Brawn | You can't spend armor Uses until you Make Camp. |\n| 6 | Panic | Willpower | You take Angry. |\n\n**#Cold**\n\n| d6 | Injury | Stat | Drawback |\n| --- | --- | --- | --- |\n| 1 | Numb Fingers | Agility | You drop what you hold. |\n| 2 | Frostbitten Toes | Agility | Your Move Maneuver only reaches #Step. |\n| 3 | Chilled Through | Brawn | You take Exhausted. |\n| 4 | Sluggish | Agility | You act last among the #Players each round. |\n| 5 | Stiff Joints | Brawn | You can't use #Two-Handed weapons. |\n| 6 | Shivering | Willpower | You can't Take a Breather while you're cold. |\n\nThe Warrior sheet rolls the right table for you when you mark a Wound.\n\n### Face Death\n\nWhen you'd mark a 5th Wound, choose 1:\n\n- **Go down:** you're Helpless and out until the Scene ends or an ally pulls you up with a Recover action. Gain a Flaw that fits.\n- **Gamble with Death:** roll Willpower against Hard. On a success, clear 1 Wound and keep acting. On a failure you go down, and on a Despair you die before the Scene ends.\n- **Bargain with Death:** clear 1 Wound and keep acting, and you owe Death something it will collect.\n- **Blaze of Glory:** take control of the Scene for one last deed, then die.\n\n### Healing Wounds\n\n| How | Clears |\n| --- | --- |\n| Tend Wounds (spend 1 Use of Medicine, roll Intellect vs Average) | 1 Wound, +1 for Triumph |\n| A Bond: once per Session, someone you share a Bond with comforts you | 1 Wound |\n| Make Camp with Provisions / a Hearty Feast | 1 Wound / 2 Wounds |\n| Enjoy Downtime | all Wounds, and every Critical Injury |\n\nWhen a Wound heals, clear the newest one first, and its Injury goes with it. A Critical Injury stays until Downtime even after its Wound is gone."
  },
  {
   "title": "Conditions",
   "md": "Every lasting trouble is now a **Condition**, in one list. Each does one thing, written in one line, and none of them ever locks. Together with Injuries they replace the old Conditions, Debilities, Afflictions, Stress, Bloodied, Push Yourself, Burdens and Banes.\n\n| Condition | Effect | How it ends |\n| --- | --- | --- |\n| **Angry** | Add 1 Setback die to Intellect, Agility and Cunning rolls. | Any clear (below). |\n| **Exhausted** | Add 1 Setback die to Brawn, Willpower and Presence rolls. | Any clear. |\n| **Ashamed** | You can't add Boost dice from your personality. | Any clear. |\n| **Afraid** | Your training counts as 0. | Any clear. |\n| **Torn** | Add 1 Setback die to every roll. | Any clear. |\n| **Prone** | Melee attacks that land on you deal +1 ᴅᴍɢ; ranged attacks from #Field or farther deal 1 less. You can't move farther than #Touch. | Stand up with a Ready Maneuver. You can drop Prone for free on your turn. |\n| **Pinned** | You can't move, and your only Action is to get free. | Wrench free (Brawn) or wriggle out (Agility) against Hard, or someone frees you. |\n| **Hidden** | Enemies can't warn an attack at you, because they don't know where you are. Your first attack from hiding adds 1 Boost die. | You attack, make noise or step into the open. |\n| **Unprepared** | Add 1 Setback die to anything that needs gear you lack. | Get the gear, or leave the place that needs it. |\n| **Encumbered** | Your Move Maneuver only reaches #Step, and you can't Sneak Past. | Drop the load. |\n| **Helpless** | Any Wound you take while Helpless kills you. | Clear a Wound, or the Scene ends. |\n\n**Taking them:** the Oracle gives Conditions with Threat and Despair, some Injuries give one, and some Moves ask you to take one as a cost. If you'd take one you already have, mark 1 Wound instead.\n\n**Any clear** works on Angry, Exhausted, Ashamed, Afraid and Torn:\n\n- **Advantage:** spend 2 Advantage on any roll to clear 1 of them from you or a #Companion within #Room.\n- **Recover (an Action):** roll Willpower against Average. A success clears 1, and Triumph clears them all. You can Recover an ally within #Touch instead.\n- **Your Drive:** once per Session, when you act on your Drive, clear 1.\n- **Take a Breather:** clear 1.\n- **Make Camp:** clear all five.\n\nThe other six end only their own way, as the table says."
  },
  {
   "title": "Combat",
   "md": "A fight runs in rounds. **The #Players roll for everything; enemies never roll.** Instead, the Oracle warns what each enemy is about to do, the #Players act, and anything they didn't stop lands at the end of the round. Each #Player gets **1 Action and 1 Maneuver** a round, and can trade the Action for a second Maneuver (see Your turn).\n\n### A round\n\n1. **Warnings:** the Oracle reads the map out loud, then says what every enemy is about to do and to whom: *the ogre raises its club over Mira; two archers draw on the bridge.* It also shows any Clocks. Warnings are the Oracle's soft Moves.\n2. **Plan:** the #Players talk it over and change plans freely until everyone agrees.\n3. **Act:** the #Players act in any order, and each rolls when they act. Threat, Despair and failures bring the Oracle's Moves right away, so a foe can strike before its warning comes due. If an earlier result makes your plan pointless, like your target already fell, switch to another Action of the same kind.\n4. **What lands:** every warning the #Players didn't stop happens now, as a hard Move, with no roll. A warned attack deals the enemy's ᴅᴍɢ; armor Uses stop it as usual, and each Wound brings an Injury from that attack's table.\n5. **Clocks tick:** fill 1 segment of every Clock. Then start the next round at step 1.\n\n**Ambushes:** when the #Players ambush, the first round has no warnings. When enemies ambush, their first warnings land before the #Players act.\n\n### Stopping a warning\n\nA warning is a promise, not a roll, so the way to beat it is to act on it:\n\n- **Take the enemy out:** drop it, pin it, knock it Prone or scare it off.\n- **Get out of reach:** move away from a warned attack. Leaving melee doesn't stop the foe you leave, though: its warned attack follows you unless you *Break Away*.\n- **Hold its attention:** *Keep Them Busy* turns it onto you, or off everyone.\n- **Stand in the way:** *Protect Another* takes the hit for someone.\n- **Guard yourself:** 2 Advantage on a *Trade Blows* hit stops that foe's warned attack on you this round.\n- **Soften it:** *Take Cover* makes warned ranged attacks deal less ᴅᴍɢ, and *Protect Another* takes the first blow for 1 less.\n\n**One hit per foe:** each enemy lands at most **one attack a round** (a #Boss two). If it already hit someone back in an exchange or a retaliation (*Trade Blows*, *Keep Them Busy*, *Wrest Control*), or 3 Threat made it strike early, its warned attack doesn't land as well. That's why an exchange is fair: the foe's blow back is its attack for the round. Despair is the exception, because it's a disaster, not an attack.\n\n### Clocks\n\nSome dangers don't wait their turn: a bridge giving way, water filling the room, a ritual finishing, guards on the way, a friend hanging off a ledge. The Oracle gives each one a **Clock**, a named circle with 2, 4, 6 or 8 segments, and shows it to everyone. The Battle tab keeps them.\n\n- **Ticking:** a Clock fills 1 segment at the end of every round. The Oracle can spend 2 Threat to fill 1 more, and a Despair fills 2.\n- **Fighting it:** a #Player can spend their Action on a Clock, rolling whatever fits: Brawn to hold the door, Intellect to break the ritual, Agility to haul a friend up. A success empties 1 segment, +1 for every 2 Advantage, and a Triumph ends the Clock for good. A failure fills 1 more.\n- **When it fills,** it happens at once, as a hard Move with no roll. The Clock was its warning.\n- **Short ones:** someone knocked off a ledge grabs the edge: a 2-segment Clock until they fall. A door being battered down: 4. Reinforcements on the road: 6.\n- **Outside a fight,** Clocks work the same way, but fill once each time the #Players make a Move instead of once a round: a guard patrol while you pick a lock, a fire spreading through the inn, a ship sinking.\n\n### Positions: the hex map\n\nIn theater of the mind it's easy to forget where everyone stands, so a fight tracks it on a map of hexes that everyone can see. Each hex is one named area. A big battlefield might be 3 hexes; a tavern might be a hex for every room, the stairs and the street outside.\n\n- **Build the map:** the Oracle lays out hexes and names each one, like the bridge, the riverbank and the tower. A hex can have partial or full cover, rough ground, and a note. Use the Battle tab, or draw hexes on paper. Everyone puts a token in a hex.\n- **Edges:** every side two hexes share is one of five things, and the Oracle picks which:\n\n| Edge | Moving across | Shooting across |\n| --- | --- | --- |\n| Open | 1 Move | Clear |\n| Doorway | 1 Move | +1 Setback die |\n| Window or rail | Both Maneuvers (trade your Action) | Clear |\n| Thin wall | Can't | Only an attack that can punch through it, with 2 Setback dice |\n| Wall | Can't | Can't |\n\n- **Links:** stairs, a ladder, a trapdoor or a tunnel can join two hexes that don't touch. Crossing a link is 1 Move, and it gives no line of fire.\n- **Line of fire:** a ranged attack or Spell needs a straight line of hexes from you to the target. A wall, a hex that isn't on the map, or a hex with full cover in between blocks it. Doorways add 1 Setback die, and a thin wall lets through only an attack strong enough to punch a hole (a heavy weapon, a battering charge, a Spell that says it breaks things; the Oracle's call).\n- **Engaged:** two tokens locked together in a hex are in melee, at #Touch. Engaging or leaving melee takes a Move Maneuver, and the foe you leave can still land its warned attack on you unless you *Break Away* (see Stopping a warning).\n- **Ranges by hex:** every Move, tag and card that names a range still works. Count hexes along the line of fire:\n\n| Range | Where | Ranged attack |\n| --- | --- | --- |\n| #Touch | Engaged with them | Average |\n| #Step or #Room | Anyone else in your hex | Easy |\n| #Field | The next hex | Average |\n| #Horizon | 2 hexes away | Hard |\n| #Horizon | 3 or more hexes away, or off the map | Daunting |\n\n- **Moving:** one Move Maneuver takes you across one open edge or doorway, across a link, or engages or leaves a foe in your hex. Entering rough ground takes 1 more Move. Trade your Action for a second Move to go two hexes.\n- **Cover:** a hex can have cover. Partial cover adds 1 Setback die to #Players' ranged attacks on anyone in it, and ranged attacks that land on #Players in it deal 1 less ᴅᴍɢ. Full cover stops ranged attacks and Spells from outside the hex, and blocks line of fire through it.\n- **Off the map:** someone beyond every hex is at #Horizon with no line of fire, unless the Oracle says they can see in.\n- **Check every round:** before the #Players plan, the Oracle reads the map out loud: who is in which hex, and who is engaged with whom.\n- **The Battle tab:** build the map in Build mode (tap ＋ to add a hex, tap the line between two hexes to change the edge, link hexes from a hex's panel), then play: tap a token to see its range, line of fire and Moves to everyone, and tap a hex to move it there, or drag tokens. It also reads the map out for you. Your sheet keeps a Position line too.\n\n### Your turn: 1 Action and 1 Maneuver\n\nOn your turn you get **1 Action** and **1 Maneuver**, in either order.\n\n- **Trade your Action:** give up your Action to take a second Maneuver. You can never take more than 2 Maneuvers a turn, however you got them.\n- **Two of the same is fine:** two Moves take you two hexes, and two Aims add 2 Boost dice.\n- **Free things don't count:** dropping Prone is free at any time on your turn. A free Maneuver from 2 Advantage still counts toward the 2.\n\n### Maneuvers\n\nA Maneuver is something small that needs no roll.\n\n- **Move:** go to the next hex, cross a link like stairs, or engage or leave a foe in your hex (see Positions).\n- **Aim:** add 1 Boost die to your next attack this turn. Aim twice for 2.\n- **Take Cover:** get behind something. Ranged attacks that land on you deal 1 less ᴅᴍɢ until the next round.\n- **Ready or stow:** draw, stow or swap a weapon or item, restring a bow, buckle loose armor or tie a shield back on.\n- **Interact:** open a door, pull a lever, grab something off a table, kick over a brazier, climb onto a ledge.\n- **Stand up:** get up from Prone.\n- **Patch Up:** make 1 Injury smaller on a #Companion within #Touch (see Wounds and Injuries). Patching yourself takes your Action, or a Maneuver if you spend 1 Use of Medicine.\n- **Assist:** give a #Companion within #Room 1 Boost die on their next roll this round.\n- **Drop Prone:** free, and doesn't count as a Maneuver.\n\nEnemies don't take Maneuvers of their own. What they do each round is in their warnings, and Threat can give one a free Maneuver.\n\n### Actions\n\nYour Action is the thing you roll for. It's one of three:\n\n- **Attack:** *Trade Blows*, or *All Out Attack* on a weak point.\n- **Use a Move:** any other Move, like *Secure an Edge*, *Keep Them Busy*, *Recover*, *Protect Another*, or fighting a Clock. Patching yourself without Medicine is this too.\n- **Trade it for a second Maneuver** (see Your turn).\n\nHow the main fight Actions work:\n\n- **Trade Blows (attack):** roll Brawn or Agility with a fitting training word. Melee is Average. Ranged depends on range and needs a line of fire (see Positions): Easy in your hex, Average when engaged or one hex away, Hard 2 hexes away, Daunting farther. A success deals the weapon's ᴅᴍɢ in Wounds, minus any the target stops with armor Uses. In melee, Threat left over lets the foe hit you back for its ᴅᴍɢ, and that hit is its attack for the round.\n- **Secure an Edge:** roll Intellect or Willpower against Average to find a weak point. On a success, the next attack on that target by anyone this round adds 1 Boost die per Success left over (up to 3). Triumph finds a true weakness that downgrades every attack on it by 1 for the rest of the fight.\n- **All Out Attack:** strike a weak point that Secure an Edge found, alone or together. One #Player rolls Trade Blows with 1 die upgraded for the weak point, and each helper spends their Action to upgrade 1 more die. On a success, the hit deals +1 Wound per helper, up to +2. Both sides deal ᴅᴍɢ: the foe hits back unless you spend 2 Advantage to stop it, and that hit back is its attack for the round.\n- **Protect Another:** stand in front of someone within #Touch. Attacks that would land on them this round land on you instead, and the first deals 1 less ᴅᴍɢ.\n- **Every other Move:** Keep Them Busy, Wrest Control, Give Chase, Break Away, Lay Down Arms, Cast a Spell, Recover and the rest, rolled as Every Move on the new dice shows.\n\n### Spending Advantage and Triumph\n\n| Spend | On your roll |\n| --- | --- |\n| 1 Advantage | Notice something useful, or give the next #Companion to act 1 Boost die |\n| 2 Advantage | Clear 1 Condition, take a free Maneuver, trigger a weapon quality, or on a hit stop that foe's warned attack on you this round |\n| 3 Advantage | Knock an enemy Prone, or give it Exhausted |\n| Triumph | Deal +1 Wound on a hit, or anything the table agrees is remarkable |\n\nIn Control and On the Back Foot are gone: warnings and guarding yourself with Advantage do that job, and All Out Attack now needs a weak point from Secure an Edge instead of In Control.\n"
  },
  {
   "title": "Every Move on the new dice",
   "md": "Every basic Move stays: Action, Adventure, Battle, Camp, Hardship, Reflection, Project and Downtime. Each keeps its name, trigger and options, and only the roll changes. Moves that fed a removed system are reworked to fit the new one. Four stay archived because you asked to remove their systems: Push Yourself, Face a Setback and the Quest Moves (see Still open).\n\n### Reading an old Move\n\n| Old wording | Now |\n| --- | --- |\n| roll +STR, +AGI and so on | roll the matching Stat plus a fitting training word, against Difficulty the Oracle sets (Average if unsure) |\n| roll with +1 for each Yes | roll the Stat in the tables below and add 1 Boost die per Yes; a −1 adds 1 Setback die |\n| ᴀᴅᴠ / ᴅɪꜱ | 1 Boost die / 1 Setback die |\n| ❮10+❯ | a success with no Threat left over |\n| ❮7-9❯ | a success with Threat left over. The Move's cost list is what the Threat buys: choose 1 cost, and with 3 or more Threat the Oracle chooses a second |\n| ❮6-❯ | a failure: the Move's miss result, and the Oracle makes a Move |\n| ❮12+❯ | a Triumph |\n| choose 2, choose 3 | spend 2 Advantage for one more pick |\n| gain 1 Hope | gone; Advantage does that job |\n| mark Stress, lose Hope, lock a Condition | take 1 Condition that fits |\n| mark a Debility box, take True ᴅᴍɢ | take 1 Wound (2 if it was big) |\n| heal HP | clear Wounds, as Healing Wounds says |\n| mark 1 Experience on a miss | gone; Experience comes from End the Session |\n\nA Despair on any Move is the Oracle's hard Move, on top of the result.\n\nEvery Move's full second-edition text is on the **Moves** tab.\n"
  },
  {
   "title": "Enemies",
   "md": "Enemies never roll, and a whole stat block fits on a card. Each #Foe has a Rank, armor Uses, Wounds, ᴅᴍɢ and a few Tricks. The #Players roll against them, and the Rank says how hard. Menace, Major and Severe, Stress, Escalations and Fear Features are gone.\n\n| Rank | Your rolls against it | Warnings a round | Armor Uses | Wounds | ᴅᴍɢ | Tricks |\n| --- | --- | --- | --- | --- | --- | --- |\n| Mob (#Minion) | As normal | 1 for the whole group | 0 | 1 each | 1 | 0 to 1 |\n| Foe | As normal | 1 | 1 | 3 | 1 | 1 |\n| Elite | Upgrade 1 Difficulty die | 1 | 2 | 5 | 2 | 2 |\n| #Boss | Upgrade 2 Difficulty dice | 2 | 3 | 8, then a second phase | 2 | 3 |\n\n- **Mobs** act as one group with one warning and one attack. A hit kills one member, +1 more per Success left over.\n- **A #Boss** gives 2 warnings a round and can land 2 attacks. When its Wounds fill the first time, it changes: a new form, a new weapon, its lair turns on you. Clear its Wounds and start phase two.\n- **Tricks** are what make a foe more than numbers: one line each, like *Pack Tactics: +1 ᴅᴍɢ when another wolf is within #Touch of the target.* A Trick can cost Threat from a #Player's roll, be always on, or happen once per fight.\n- **Weak to and Resists:** an attack that hits a weakness is downgraded once (a Challenge becomes Difficulty, or remove a Difficulty). One that hits a resistance is upgraded once.\n- **Morale:** most foes flee or surrender when half their side is down. Foes take Conditions too, like Prone, Pinned, Exhausted and Afraid. An Afraid foe's warnings are about getting away, not attacking. Their armor stops ᴅᴍɢ with Uses, by tag, like yours.\n\n### How enemies hurt you\n\nEnemies hurt you in three ways, and none of them is a roll: a warning that lands at the end of the round, a hit back when your *Trade Blows* shows Threat or fails, and the Oracle's Moves on your Threat and Despair. Each enemy still lands only one attack a round (see Combat).\n\nOutside a fight it's the same. When you sneak past, lie to or chase a #Nonplayer, you roll and their Rank sets how hard.\n\n### Example\n\n**Bandit Captain** · Elite (your rolls against him upgrade 1 Difficulty die) · Armor 2 Uses (mail: #Slash, #Pierce) · Wounds 5 · ᴅᴍɢ 2 (greataxe, #Slash)\n\n- *Rally the Gang:* when a #Player's roll near him shows 2 Threat, every fallen Mob member gets back up.\n- *Dirty Fighter:* once per fight, throw sand: a #Player within #Touch takes Angry.\n- *Weak to fire,* because of the barrels of oil behind him."
  },
  {
   "title": "The Oracle's Moves",
   "md": "The Oracle makes a Move only at four clear moments, so no one has to guess. A soft Move is a warning or a small cost. A hard Move is a real loss that can't be avoided.\n\n| When | Soft or hard | What the Oracle does |\n| --- | --- | --- |\n| Threat on a #Player's roll | Soft, or hard at 3 Threat | Spends it using the table below |\n| Despair on any roll | Hard | Something terrible, from the table below |\n| A #Player fails | Soft | They don't get what they wanted, and the Oracle says how the situation gets worse |\n| The end of the round | Hard | Every warning the #Players didn't stop lands, and every Clock ticks. A Clock that fills happens |\n\n**The one rule:** never a hard Move without a warning first, unless the dice show 3 Threat or a Despair. Warnings and Clocks are how the Oracle gives that warning, so danger still comes every round no matter how well the #Players roll, and every Threat gives the Oracle something to spend.\n\n### Spending Threat and Despair\n\n| Spend | On a #Player's roll |\n| --- | --- |\n| 1 Threat | A small cost: drop something, lose a little ground, or add 1 Setback die to their next roll |\n| 2 Threat | Give them a Condition that fits, an enemy takes a free Maneuver, or a Clock fills 1 segment |\n| 3 Threat | An enemy's warning lands right now, or the Scene shifts against them |\n| Despair | Mark 1 Wound (with its Injury), break a weapon or armor, or bring in a new danger |\n\n### Outside a fight\n\nThe same rules apply. A failed *Sneak Past* means you're spotted, and Threat on it might mean you also dropped the key. Moves keep their triggers, and their option lists change like this:\n\n- The old ❮10+❯ result is now a success. Choose 1 option from the list, +1 more for every 2 Advantage.\n- The old ❮7-9❯ costs are what Threat can buy on that Move.\n- The old ❮6-❯ result is now a failure. Experience is no longer marked on a failure.\n"
  },
  {
   "title": "Talismans",
   "md": "Trinkets become **Talismans**: magic items that only work once you've **Kindled** them, like attunement in D&D. You can have up to **3 Kindled Talismans** at a time.\n\n- **Kindle:** hold the item through a Take a Breather or Make Camp and learn its name. It works for you from then on.\n- **Let go:** you can stop Kindling a Talisman at any time, for free. If someone else Kindles it, yours ends.\n- **Which items:** anything with the #Kindle tag. All Grand and Wondrous items and all Artifacts have it. Lesser and Fine items mostly don't, and work for anyone.\n- **Limits:** a Talisman can say who may Kindle it, like only a Warrior or only someone with a Bond to its maker.\n\n### Starter Talismans\n\n| Talisman | Grade | While Kindled |\n| --- | --- | --- |\n| Wolf-Tooth Charm | Lesser | +1 Boost die when you track or hunt |\n| Saint's Knucklebone | Lesser | Once per Scene, clear Ashamed or Afraid |\n| Iron Nail of the Hearth | Lesser | Fey and Changelings can't touch you uninvited |\n| Mourning Locket | Fine | Once per Session, clear 1 Condition from yourself |\n| Truthlight Lantern | Fine | Your light shows hidden and invisible things within #Room |\n| Blackthorn Ring | Fine | Once per fight, an attack that lands on you deals 1 less ᴅᴍɢ |\n\nThe old Ward trinkets and their Ward bonuses go to the Archive, because Afflictions are gone. The Gadgeteer's wind-up Trinkets are a different thing and keep their name.\n"
  },
  {
   "title": "Levels 1 to 10",
   "md": "Every class levels like a D&D class, from Level 1 to 10 (and past it, for Advancements only), and every class uses the same table. **Every level gives your class something of its own.** What changes between classes is the core Move, the Feats, the signature Feature and the Class Features you choose from. Tiers, Growth, Practice and Path questions are gone.\n\n| Level | You gain |\n| --- | --- |\n| 1 | Core Move (Rank 1) · Stats, personality and training |\n| 2 | A **Feat** from your class's list |\n| 3 | Core Move Rank 2 · your class's **signature Feature** (its old Hope Feature, reworked) |\n| 4 | A **Feat** from your class's list |\n| 5 | Core Move Rank 3 |\n| 6 | A **Feat** from your class's list |\n| 7 | Core Move Rank 4 · a Class Feature from your class's list |\n| 8 | A **Feat** from your class's list |\n| 9 | Core Move Rank 5 |\n| 10 | Core Move Rank 6 · your class's capstone |\n| 11 and up | Nothing new from your class. You keep leveling for Advancements |\n\n**Every Level Up** you also choose **1 Advancement** (below) and add 1 rank to a training word, or a new training word at rank 1. Your Wounds never go up.\n\n### Advancements\n\nThese are the site's Advancements, kept and converted. The boxes show how many times you can take each one; ∞ has no limit. A group unlocks at the Level shown and adds to the ones before it.\n\n| From | Advancement | Times |\n| --- | --- | --- |\n| Level 1 | +1 to any Stat (max 4) | 2 |\n| Level 1 | Gain a Path and its Starting Move | 2 |\n| Level 1 | Advance a Path: gain one more Move from a Path you have | 4 |\n| Level 1 | Reveal a Struggle | 1 |\n| Level 1 | Gain a Domain Card | 3 |\n| Level 1 | Change your Class | ∞ |\n| Level 5 | +1 to any Stat (max 4) | 1 |\n| Level 5 | Gain a Path and its Starting Move | 1 |\n| Level 5 | Advance a Path: gain one more Move from a Path you have | 10 |\n| Level 5 | Obtain a magic item (Fine or lower, or one made with your Oracle) | ∞ |\n| Level 5 | Add 2 training ranks (was: +1 max Stress) | 2 |\n| Level 5 | Gain a Domain Card | 2 |\n| Level 5 | Gain a Talent | 1 |\n| Level 10 | +1 to your Key Stat (max 5) | 1 |\n| Level 10 | Gain a Path and its Starting Move | 1 |\n| Level 10 | Advance a Path: gain one more Move from a Path you have | 4 |\n| Level 10 | Obtain an Artifact | 1 |\n| Level 10 | Add 2 training ranks (was: +1 max Stress) | 2 |\n| Level 10 | Gain a Domain Card | 2 |\n| Level 10 | Gain a Talent | 1 |\n\n- **Core Move Ranks:** the old Tiers 1 to 6 of each class's Starting Move become Ranks 1 to 6, so the core Move keeps growing all the way to 10.\n- **Signature Feature:** every class's old Hope Feature becomes the Feature it gains at Level 3, rewritten without Hope.\n- **Class Features:** each class has its own list of 6, and you pick 1 at Level 7. The capstone at Level 10 is a choice of 2. This is where the variety comes from.\n- **Feats:** each class has a list of about 8 small class abilities. Pick one at Levels 2, 4, 6 and 8, and each Feat only once. The Warrior's are on its page; the other classes get theirs when they're rebuilt (UNFINISHED).\n- **Paths:** you gain Paths from Advancements and from the Struggle reward Broaden Your Training. The limit stays 4. A new Path gives you its Starting Move. **Advance a Path** gives you one more Move of your choice from a Path you already have; it replaces the old Path questions. There are 18 boxes in all (4 from Level 1, 10 from Level 5, 4 from Level 10), enough to fill most Paths if you spend on them.\n- **Leveling up:** you Level Up when your **5-box** Experience track fills, from the End the Session questions or the Train downtime. Failed rolls no longer mark Experience.\n- **Past Level 10:** you keep leveling, but your class gives nothing new. Each Level Up past 10 is only **1 Advancement** from any group, the Level 10 group included, and 1 training rank. That is where the late game grows.\n"
  },
  {
   "title": "The Warrior",
   "md": "*An expert in arms. Sharpen your weapons with precision.* The Warrior is the first class rebuilt on the new rules, and the Sheet tab is built for it.\n\n- **Key Stat:** Brawn.\n- **Suggested Stats:** Brawn 3, Agility 2, Willpower 2, Cunning 2, Intellect 1, Presence 1.\n- **Suggested training** (pick 3, ranks 2, 1, 1): Swordplay, Axes and Hammers, Spears, Archery, Brawling, Shields, Soldiering, Tactics, Intimidation.\n- **Suggested personality:** Stubborn, Loyal, Hot-headed, Grim, Proud, Steady.\n- **Wounds:** 4, like everyone, and a 5th means *Face Death*. Starting gear stays as it is on the site: two Common weapons, one Common armor, one carrier and your Coin Purse. Until weapons are converted, a light weapon is ᴅᴍɢ 1, a heavy one ᴅᴍɢ 2, and your armor's tags and Uses go on the sheet.\n\n### Core Move: Fighting Styles\n\n**Weapon Mastery:** you can Attack with Brawn or Agility with any weapon, whichever you like.\n\n**Styles:** learn 1 Style at Level 1. At Levels 3, 5, 7, 9 and 10, learn a new Style or **Master** one you know. A learned Style gives its first line; a Mastered Style gives both. That's the whole core Move: no ranks to track, no tables of tags.\n\n| Style | Learned | Mastered |\n| --- | --- | --- |\n| **Archer** | Your ranged attacks add 1 Boost die. | Spend 2 Advantage on a ranged hit to hit a second target within #Step of the first. |\n| **Brawler** | Your unarmed strikes deal ᴅᴍɢ 1, and 2 Advantage knocks the target Prone. | Your unarmed strikes deal ᴅᴍɢ 2. |\n| **Dualwielder** | With a weapon in each hand, upgrade 1 die on your melee attacks. | Spend 2 Advantage on a hit to strike a second foe within #Touch. |\n| **Duelist** | With a one-handed weapon and your other hand empty, a foe only hits you back on *Trade Blows* when 2 Threat show, not 1. | Once per fight, when a warned melee attack would land on you, it misses and you make a free attack back. |\n| **Heavyhitter** | Ignore #Clumsy. With a #Two-Handed weapon, spend 2 Advantage on a hit to deal +1 ᴅᴍɢ. | That costs only 1 Advantage. |\n| **Thrower** | Any weapon you hold can be thrown up to #Room, and it comes back to your hand at the end of your turn. | Throw two weapons as one Action: one roll, and each deals its ᴅᴍɢ. |\n\n### Feats (Levels 2, 4, 6 and 8)\n\nPick one at each of those Levels. Each Feat can be taken once.\n\n| Feat | What it does |\n| --- | --- |\n| **Armor Drill** | Once per fight, stop 1 ᴅᴍɢ with your armor without spending a Use. |\n| **Shield Bash** | With a shield, spend 2 Advantage on a melee hit to knock the foe Prone. |\n| **Battle Cry** | Once per fight, as a Maneuver, give every #Companion within #Room 1 Boost die on their next attack. |\n| **Read the Fight** | At the start of a fight, ask the Oracle which foe is most dangerous. Your first attack on it adds 1 Boost die. |\n| **Hard to Kill** | Your first Injury each fight is one step less severe. |\n| **Weapon Care** | When you Make Camp, restore 1 Use to a weapon or armor. |\n| **Quick Feet** | When you leave melee, the foe's warned attack doesn't follow you. |\n| **Stand Firm** | You can't be knocked Prone while you're on your feet and holding a weapon. |\n\n### Level 3: No Mercy\n\nThe Warrior's old Hope Feature, as its signature Feature. **No Mercy:** once per Scene, upgrade 2 dice in an Attack's pool. If that hit drops the foe, you can use No Mercy again this Scene.\n\n### Level 7: Class Feature (choose 1)\n\n| Feature | What it does |\n| --- | --- |\n| **Iron Wall** | Your Take Cover Maneuver also covers a #Companion within #Touch. |\n| **Cleave** | When a hit drops a foe, make a free attack on another foe within #Touch. |\n| **Single Combat** | Against a single foe, add 1 Boost die to your attacks. |\n| **Grit Teeth** | Once per fight, clear 1 Wound and its Injury as a Maneuver. |\n| **Bodyguard** | When you Protect Another, every attack you take for them deals 1 less ᴅᴍɢ. |\n| **Weapon Focus** | Choose a weapon group. Your Attacks with it upgrade 1 extra die. |\n\n### Level 10: Capstone (choose 1)\n\n- **Unbroken:** the first time you'd Face Death each fight, clear 2 Wounds and their Injuries instead.\n- **Warlord:** each round, give every #Companion 1 Boost die.\n\n### The Warrior from 1 to 10\n\n| Level | The Warrior gains |\n| --- | --- |\n| 1 | Fighting Styles (Weapon Mastery + 1 Style) |\n| 2 | A Feat |\n| 3 | No Mercy · learn or Master a Style |\n| 4 | A Feat |\n| 5 | Learn or Master a Style |\n| 6 | A Feat |\n| 7 | A Class Feature · learn or Master a Style |\n| 8 | A Feat |\n| 9 | Learn or Master a Style |\n| 10 | Learn or Master a Style · Unbroken or Warlord |\n| 11 and up | Nothing new from the class: 1 Advancement and 1 training rank |\n"
  },
  {
   "title": "What moves to the Archive",
   "md": "Nothing is deleted. Every rule below leaves play but is kept word for word on a new **Archive** page on the site, and the whole current rules file (v1.86) is saved in the repo as a frozen copy, so any old rule can be brought back.\n\n| Removed | What replaces it |\n| --- | --- |\n| Hope, Hope & Fear page, Hope cost on Knacks, Granted Hope and Open Fear variants | Advantage, Triumph and Boost dice. Tempt Fate stays, as pure luck. |\n| Hope Features | Each class's Level 3 signature Feature |\n| Fear and the Oracle's Fear economy | Threat, Despair and the Oracle's Moves |\n| The seven old stats (AGI, FIN, INS, KNO, PRE, STR, VIG) | Six new Stats: Brawn, Agility, Intellect, Cunning, Willpower and Presence. Each class still names a Key Stat. |\n| Knacks | Training words; the old examples become word lists |\n| Afflictions page, Wards, Resist tokens, #Affliction weapon tags | Conditions, Wounds and Injuries. Weather It stays, reworked. |\n| Ward Trinkets | Talismans |\n| Stress track | Conditions. Face Desolation and Lose Your Composure stay, reworked; Domain card Stress costs come later. |\n| Debilities | Injuries. Treat a Debility becomes Treat an Injury. |\n| Dark Heritage, Dark Gifts, Urges, the Darkness die and Gloamwine (tried in this preview) | Nothing. Torn now adds 1 Setback die to every roll. |\n| The Struggle reward Achieve a Breakthrough | Nothing. Resolving a Struggle offers the other three rewards. |\n| Push Yourself | Nothing |\n| Style and stunts in Face the Odds | Nothing; Face the Odds itself stays |\n| The old stat Conditions and locking | One list of Conditions, which never lock |\n| The Rattled Burden | The Afraid and Ashamed Conditions |\n| Vigor, HP, HP Limit, Bloodied, raising max HP | Four Wound boxes; a 5th Wound means Face Death |\n| Toughness, Mitigation and ᴅᴍɢ dice | Flat ᴅᴍɢ, and armor Uses that stop ᴅᴍɢ when the armor's tag matches the attack |\n| Burdens and Banes | Prone, Pinned, Hidden, Unprepared, Encumbered and Helpless became Conditions. Restrained, Lost, Scarred, Hounded and Beholden: nothing yet. |\n| The preview's armor Defense and d6 Injury table (tried in this preview) | Injuries rolled by the attack's tag, and armor Uses |\n| In Control, On the Back Foot, Initiative page | Combat rounds. All Out Attack stays and needs a weak point. |\n| Ranges & Moving card | Positions on a hex map |\n| 2 to 4 zones in a row, with range by zones away (tried in this preview) | A hex map with named hexes, edges, links and line of fire |\n| Menace page, Major and Severe, NPC Stress, Escalations, Fear Features | Enemy Ranks |\n| Quests page, the four Quest Moves, the Lose ground option | Nothing yet |\n| Face a Setback | Threat and Despair |\n| Tiers, Growth, Practice, Path questions | Levels 1 to 10 with Advancements; Path Moves come from the Advance a Path Advancement |\n| The Warrior's 7-rank Fighting Styles | Learned and Mastered Styles |\n| The 2d6 result bands (10+, 7-9, 6-) | The narrative dice, read with Reading an old Move |\n| Small Parties variant | Nothing yet |\n| Up to 3 Maneuvers a turn, the 2nd and 3rd rolled, and Full Maneuvers like Dash and Hunker Down (tried in this preview) | 1 Action and 1 Maneuver, with the Action tradable for a second Maneuver |\n| Sides taking turns, the Oracle picking who goes first, and enemies rolling their own dice (tried in this preview) | Warnings, what lands at the end of the round, one hit per foe, and Clocks. Enemies never roll |\n\nKept from the current site and shown on the sheet or in the Library: starting equipment, Advancements, Paths, Domains and Domain cards, Talents, Drives, Flaws, Origins, Relationships, Bonds, Struggles, Group, items, Artifacts, tags, Wild Magic, variants and reference pages. Where they still use old words, the Library marks them.\n\nLeft for later, not archived: the other classes and their Moves, 1,368 Domain cards that cost Stress, about 400 weapons, and Struggle rewards that mention Practice.\n"
  }
 ],
 "groups": [
  {
   "id": "action",
   "name": "Action",
   "intro": "Moves you can make at any time, in or out of a fight, whenever the fiction calls for them."
  },
  {
   "id": "adventure",
   "name": "Adventure",
   "intro": "Moves for exploring, traveling, and learning about the places and dangers ahead."
  },
  {
   "id": "battle",
   "name": "Battle",
   "intro": "Moves for fighting. Combat on the Rules tab says how a round works, what a Maneuver is, and how zones track who is where."
  },
  {
   "id": "camp",
   "name": "Camp",
   "intro": "Moves for when the #Members stop to rest. Most happen while you Make Camp."
  },
  {
   "id": "hardship",
   "name": "Hardship",
   "intro": "Moves for when things go badly: hurt, shaken, or facing death."
  },
  {
   "id": "personal",
   "name": "Reflection",
   "intro": "Moves for the story between your characters: comfort, Bonds, Struggles, Levelling Up, and the End the Session Move you make at the end of every session."
  },
  {
   "id": "project",
   "name": "Project",
   "intro": "Moves for long work that takes time: crafting, researching, and rituals. They have no roll, so they're unchanged."
  },
  {
   "id": "downtime",
   "name": "Downtime",
   "intro": "Activities you spend Downtime on when you **Enjoy Downtime**. The number is the Downtime it costs."
  },
  {
   "id": "reference",
   "name": "Reference",
   "intro": "Rules to look up while you play. These aren't Moves you make; they explain how things work."
  }
 ],
 "moves": [
  {
   "group": "action",
   "name": "Aid Another",
   "roll": "No roll",
   "md": "When you **help a #Being**, they add 1 {boost} die to their roll, or do it more effectively. Before they roll, choose one:\n\n- *It's risky;* all consequences from this also affect you\n- *It's straining;* take 1 Condition that fits\n- *It's frustrating;* erase **1 Depth** with them\n\n*Show the help: what do you hand over, shout, or block? Do they see it coming, or does it surprise them?*",
   "was": "Aid Another"
  },
  {
   "group": "action",
   "name": "Pull Strings",
   "roll": "Presence, Cunning or Brawn, against the target's Rank",
   "md": "When you **convince or manipulate a #Nonplayer into doing what you want**, choose a Stat and roll it. The Oracle sets the Difficulty from the target's Rank.\n\n- **Presence** if you persuade them openly and honestly. They might ask for a promise or payment, or only partly follow through\n- **Cunning** if you deceive them with false words or sleight of hand. They might add a twist or learn something about you\n- **Brawn** if you threaten their safety or interests. They might go back on their word later, escalate the conflict, or look to escape\n\n@success They'll do it as best as they can.\n@threat They'll try, but the Oracle adds a complication from the list for your Stat.\n@failure They make things worse, and the Oracle makes a Move.\n\nTo convince or manipulate a #Player, ask them how you could succeed. They will either answer or ask you to *Sense Motive*.\n\n*What do they want that you can use? What do you say, and what does your face do while you say it?*",
   "was": "Pull Strings (+PRE)"
  },
  {
   "group": "action",
   "name": "Cast a Spell",
   "roll": "Your magic's Stat + a casting training word",
   "md": "When you **invoke magic you can use**, say what you want to happen. You need an arcane focus equipped: a Primary or Secondary with #Focus (innate foci always count). Roll the Stat your magic uses (the Oracle names it until your class does) with a fitting casting training word. The Oracle tells you the effect's ᴍᴀɢ and compares it to your Casting Limit:\n\n- **ᴍᴀɢ below your Casting Limit:** Average (2 {difficulty})\n- **ᴍᴀɢ equal to your Casting Limit:** Hard (3 {difficulty})\n- **ᴍᴀɢ above your Casting Limit:** beyond you; settle for a lesser effect or *Perform a Ritual*\n\n@success The effect comes to fruition as intended.\n@threat It happens, but choose 1:\n\n- A unique option from your magic's source\n- *The effort is tiring;* take 1 Condition (Exhausted fits)\n- *There's a twist;* the Oracle adds an \"and\" or \"but\" to its effect\n\n@failure Something goes terribly wrong, and the Oracle makes a Move.\n\n*What does your magic look, sound, and feel like coming out of you? What does it leave behind when it's gone?*",
   "was": "Cast a Spell (+Variable)"
  },
  {
   "group": "action",
   "name": "Sneak Past",
   "roll": "Cunning, or Agility for pure stealth, against the watchers",
   "md": "When you **stealthily evade notice**, roll Cunning, or Agility if it's pure quiet movement. The Oracle sets the Difficulty from whoever is watching.\n\n@success You remain completely undetected.\n@threat You get past, but choose 1:\n\n- *Someone notices signs of your presence;* add 1 {setback} die to *Sneak Past* until suspicion fades\n- *You did it by the skin of your teeth;* take 1 Condition\n- *You stumble into a hazardous or compromising position;* you don't have long before you're caught or exposed\n\n@failure You're spotted or expected, and the Oracle makes a Move.\n\n*What's the one sound you're terrified of making? Where do you hide when footsteps come close?*",
   "was": "Sneak Past (+FIN)"
  },
  {
   "group": "action",
   "name": "Face the Odds",
   "roll": "The Stat the Oracle names",
   "md": "When you **contend with a risk, threat, or obstacle** and no other Move fits, say how you do it. This is the Move for anything else: dodging a blade, holding up a falling ceiling, winning over a whole courtroom. The Oracle names the Stat, add a training word that fits, and roll:\n\n- **Brawn** if you push, lift, break or overpower something\n- **Agility** if you run, jump, dodge, climb, aim, or do careful work with your hands\n- **Willpower** if you endure pain, exhaustion or fear, or trust your gut\n- **Intellect** if you notice danger, read a situation, plan, or work out how something works\n- **Presence** if you charm, impress, or provoke\n- **Cunning** if you trick, cheat, or play dirty\n\n@success You overcome it flawlessly.\n@threat You prevail, but choose 1:\n\n- *The effort drains or rattles you;* take 1 Condition\n- *You draw unwanted attention or escalate the situation;* the Oracle says how after you choose this\n- *You lose or break something;* choose what. The Oracle may ask for more\n\n@failure Your efforts are thwarted or go terribly wrong, and the Oracle makes a Move.\n\n*Paint it: what do you use around you, and what would happen if it went wrong?*",
   "was": "Face the Odds (+Variable)"
  },
  {
   "group": "action",
   "name": "Struggle as One",
   "roll": "Everyone rolls their own Stat",
   "md": "When a danger threatens the whole group, everyone involved says how they deal with it in one sentence, and rolls the Stat that fits. If most of you succeed, the group overcomes it. Otherwise, the Oracle makes a Move. Then each of you reads your own roll:\n\n@success You come through cleanly.\n@triumph You can also take a cost from the list below yourself, so that someone who had Threat left over avoids theirs.\n@threat Choose 1:\n\n- *You lose or break something;* choose what. The Oracle may ask for more\n- *You're thrown off course;* you end up separated, delayed, or out of position\n- *Trouble finds you;* you suffer a new danger or complication\n\n@failure You end up in a bad spot, and the Oracle describes it.\n\n*Who takes the lead, and who trusts them without asking? What do you shout to each other?*",
   "was": "Struggle as One"
  },
  {
   "group": "action",
   "name": "Tempt Fate",
   "roll": "2 {ability} against 2 {difficulty}",
   "md": "When **the outcome is left to chance**, roll 2 {ability} dice against 2 {difficulty} dice. No Stat and no training count; this is pure luck. Help, a lucky charm or a clever setup can still add {boost} dice.\n\n@success Things go your way.\n@threat They do, but with a tradeoff; ask the Oracle what.\n@failure You get the opposite.\n\n*What are you betting on, and who's watching you roll the dice? What do you whisper before you let go?*",
   "was": "Tempt Fate (+Hope Spent)"
  },
  {
   "group": "action",
   "name": "Ask the Oracle",
   "roll": "2d6, not a Move",
   "md": "When you want to know something the story hasn't settled yet (what lies past the ridge, how a #Nonplayer reacts, whether the storm breaks), ask the Oracle. They answer truthfully, or ask what you think and build on it.\n\nIf the Oracle can't decide, or you play without one, ask a yes-or-no question and decide how likely a \"yes\" is. Then roll 2 ordinary six-sided dice and add them up:\n\n- *Likely:* **5 or higher** means yes.\n- *50/50:* **7 or higher** means yes.\n- *Unlikely:* **9 or higher** means yes.\n\nAnything lower means no. On doubles, add a twist: \"yes, and…\" or \"no, and…\".\n\n**Not a loophole.** Asking the Oracle is for learning what's true in the fiction. It can't replace a Move, undo a consequence, skip a roll, or stand in for *Tempt Fate*. If something is at stake, or the outcome is left to chance, make the Move or Tempt Fate instead.\n\n*Before you roll, say what you hope the answer is, and what you're afraid it is.*",
   "was": "Ask the Oracle"
  },
  {
   "group": "action",
   "name": "Sense Motive",
   "roll": "Intellect, or Presence while you talk",
   "md": "When you **scrutinize someone throughout a conversation**, roll Intellect, or Presence if you're steering the talk. Against a #Nonplayer, the Oracle sets the Difficulty from their Rank; against a #Player, it's Average.\n\n@success Ask their #Player two questions during the conversation (the Oracle answers for a #Nonplayer).\n@threat Ask only one.\n@failure Studying a #Nonplayer, you're discovered or interrupted, and the Oracle makes a Move. Studying a #Player, they ask you a question instead.\n\nThe questions can be about a character's thoughts, feelings, or motivations. All answers must be truthful, even if the character might not be. For example:\n\n- Are you lying about ___________?\n- How might I get you to ___________?\n- How do you feel about ___________?\n- What do you desire most?\n\n*What gives them away: a glance, a pause, a hand that won't stay still? What do they think you can't see?*",
   "was": "Sense Motive (+INS)"
  },
  {
   "group": "action",
   "name": "Call In a Contact",
   "roll": "Presence + 1 {boost} per Yes",
   "md": "When you **need help from someone you've already met in the story** (a contact, #Companion, rival, or organization), say who they are and what history you share. This Move can't change how they feel about you. Answer the questions below, then roll Presence with 1 {boost} die for each \"Yes\":\n\n- Have you helped them, earned their trust, or parted on good terms?\n- Are they in a position to help, and do you know how to find or contact them?\n- Is there a good reason they would want to help you?\n\n@success They help, and you choose 1:\n\n- *They're the right person;* they have exactly the skills or resources the problem calls for\n- *They're generous;* they help right away and ask little or nothing in return\n- *They open doors;* their involvement brings contacts or opportunities you didn't expect\n- *They vouch for you;* their word earns you trust with someone who matters\n\n@threat They help, but the Oracle chooses 1:\n\n- *They want a favor first;* they'll help once you help them\n- *They're out of their depth;* not quite cut out for this\n- *They have an agenda;* you can't exactly trust them\n- *They're exposed;* helping you puts them at risk\n\n@failure You choose 1 from the second list and the Oracle chooses another.\n\n*Who is this person to you, and what was the last thing you said to each other?*",
   "was": "Call In a Contact (+Questions)"
  },
  {
   "group": "adventure",
   "name": "Break Away",
   "roll": "Agility or Brawn + 1 {boost} per item",
   "md": "When you **try to escape an immediate threat**, alone or with #Companions, roll Agility to slip away or Brawn to bull through, with 1 {boost} die for each that applies:\n\n- Your escape route was planned in advance\n- The threat is slow, cumbersome, or otherwise constrained\n- The threat is distracted, delayed, or held off by someone buying time\n\nAdd 1 {setback} die if #Companions escaping are slowed by heavy loads, injury, age or youth, or anything else that would noticeably slow the escape.\n\n@success You get away, but choose 1 from the list below.\n@threat You get away, but choose 1 and the Oracle chooses 1:\n\n- *You're scattered;* any #Companions escaping with you become separated\n- *It's costly;* you lose something valuable, useful, or important during the escape; choose what. The Oracle may ask for more\n- *Out of the frying pan;* you stumble into a new danger, complication, or unwanted situation\n- *It's not over;* you escape for now, but the threat remains active and may find you again soon\n\n@failure The escape fails, stalls, or succeeds at a severe cost, and the Oracle makes a Move.\n\n*What do you leave behind to get out: a weapon, a friend's trust, your dignity?*",
   "was": "Break Away"
  },
  {
   "group": "adventure",
   "name": "Recall Lore",
   "roll": "Intellect + 1 {boost} per Yes",
   "md": "When you **search your memory for information about a specific subject**, ask the Oracle one question about it, answer the questions below, then roll Intellect with 1 {boost} die for each \"Yes\":\n\n- Do you have access to a book or equivalent record about this subject?\n- Is this subject related to your Origins?\n- Is this subject relevant to your Struggle?\n\n@success The Oracle answers generously.\n@triumph You or a #Companion also add 1 {boost} die the first time someone acts on the answer.\n@threat The Oracle answers generously, then spends the Threat as usual.\n@failure The Oracle answers with danger or an unwelcome truth, and makes a Move.\n\nExample questions: Where is ___ located? What could have caused ___? What might be the best way to accomplish ___? What have I heard or read about ___? How might I gain access to ___?\n\n*Where did you learn this: a book, a grandmother, a scar? What detail do you remember that nobody else would?*",
   "was": "Recall Lore (+Questions)"
  },
  {
   "group": "adventure",
   "name": "Undertake a Perilous Journey",
   "roll": "The leader's Willpower, or Intellect with a map",
   "md": "When you **travel through hostile territory**, choose a destination, a leader, and a pace:\n\n- *Quickly, risking it all:* add 1 {setback} die, and everyone takes Exhausted; you arrive earlier than expected\n- *Regular pace:* only the leader takes Exhausted; you arrive when expected\n- *Slow & careful:* add 1 {boost} die; you arrive later than expected\n\nThe journey's Rank sets the Difficulty: Troublesome Easy (1 {difficulty}), Dangerous Average (2), Formidable Hard (3), Extreme Daunting (4). Transport or good preparation can add {boost} dice. An **Epic** journey is made of legs: make this Move once for each leg, and only the last one arrives.\n\nThe leader rolls Willpower, or Intellect if they have a map.\n\n@triumph You arrive with a boon.\n@success You arrive; choose 1 from the list below.\n@threat You arrive; the Oracle chooses 2 from the list, unless the leader takes 1 Condition to choose instead:\n\n- *You were followed;* let whoever followed you arrive with you, or everyone takes 1 Condition to lose them\n- *Trouble awaits;* something dangerous or unpleasant is waiting at your destination\n- *Danger on the road;* you meet something dangerous along the way, but you have the drop on it\n- *Hard travel;* your transport is broken, injured, or otherwise impaired. Without one, everyone takes 1 Condition instead\n- *The journey takes its toll;* everyone takes 1 Condition, or the Oracle chooses another fitting consequence\n\n@failure A danger surprises you, and the Oracle makes a Move.\n\n*Picture the road: the weather, the land, how long the days feel. Who leads, and how do the others feel about it?*",
   "was": "Undertake a Perilous Journey"
  },
  {
   "group": "adventure",
   "name": "Scavenge for Resources",
   "roll": "Intellect",
   "md": "When you **search your surroundings for useful natural resources**, roll Intellect.\n\n@success Choose 3, in any mix:\n\n- *Stock up;* gain 1 Use of Adventuring Gear, Medicine, or Provisions\n- *Make do;* improvise the gear someone's missing; they clear **Unprepared**\n\n@threat Choose 2, or take Exhausted to choose a third.\n@failure You find something dangerous, or it finds you, and the Oracle makes a Move.\n\n*What do you find, and what made it hard to get? What did you have to touch, climb, or kill for it?*",
   "was": "Scavenge for Resources (+KNO)"
  },
  {
   "group": "adventure",
   "name": "Do Your Homework",
   "roll": "Intellect",
   "md": "When you **spend time researching a dangerous place before exploring it** (often during *Enjoy Downtime*), gathering rumors, studying records, or questioning locals, name the place and roll Intellect.\n\n@success Choose 2.\n@threat Choose 1, but part of it is incomplete, outdated, or slightly wrong.\n\n- *A map or route;* you acquire a map, route, or useful landmark. Add 1 {boost} die to the first roll where it meaningfully helps\n- *A hazard or trap;* describe the trap, hazard, or environmental danger. Add 1 {boost} die to the first roll to overcome or avoid it\n- *A reward;* describe the valuable treasure, resource, or reward\n- *A threat;* describe the dangerous creature, faction, or threat in the area. Add 1 {boost} die to your first roll against it\n- *A secret;* tell us something useful about the area's history, layout, customs, politics, or secrets\n- *A tool;* you acquire something useful for the expedition, such as a key, password, contact, tool, or map fragment\n\n@failure Choose 1 anyway, but the Oracle tells you what it cost to learn, and the information is misleading.\n\n*Who did you ask, what did you read, and what did it cost you to find out? What doesn't add up?*",
   "was": "Do Your Homework (+KNO)"
  },
  {
   "group": "adventure",
   "name": "Scout Ahead",
   "roll": "The Stat for how you scout",
   "md": "When you **split from the group to scout a dangerous area**, say how you go about it and roll:\n\n- **Brawn** if you break through obstacles or force a path\n- **Willpower** if you endure the dangers along the way\n- **Agility** if you move unseen or quickly navigate hazards\n- **Intellect** if you analyze clues, follow tracks, predict dangers, or rely on planning\n- **Presence** if you gather information through conversation\n- **Cunning** if you blend in or deceive the locals\n\n@success You make it back safely and the Oracle describes what you discovered. Choose 2:\n@threat You make it back, and choose only 1:\n\n- *You're stealthy;* you leave no sign of your presence and draw no suspicion\n- *You're perceptive;* you notice something hidden, unusual, or not what it first appeared to be\n- *You gather intel;* you learn something important about the area's inhabitants, leadership, or defenses\n- *You size it up;* you identify the greatest threat, danger, or obstacle ahead\n- *You spot a chance;* you discover an opportunity, resource, or point of interest\n- *You pocket something;* you acquire something small and useful without being noticed\n- *You prepare the way;* set up an advantage for the group's return and describe it\n- *You set a snare;* you set a trap in that area\n\n@failure Choose 1: you make it back, but trouble follows close behind; or you don't make it back, and the Oracle tells you where you ended up and what danger you face.\n\n*What's the first thing you notice, and what's the thing you almost missed?*",
   "was": "Scout Ahead (+Variable)"
  },
  {
   "group": "adventure",
   "name": "Unearth Secrets",
   "roll": "Intellect",
   "md": "When you **search, investigate, or observe your surroundings for something hidden or unusual**, ask the Oracle, \"*What do I notice?*\" The Oracle tells you what you discover. If there's something worth discovering, roll Intellect. Whatever you roll, you always discover something.\n\n@success Your discovery is clear and significant.\n@threat Choose 1:\n\n- *The discovery is incomplete;* you get an important clue, but no clear answer\n- *The discovery puts you at risk;* the Oracle says how after you choose this option\n- *The discovery rattles you;* take 1 Condition\n- *The discovery shakes your confidence;* take Afraid\n\n@failure The discovery is dangerous, and the Oracle makes a Move.\n\n*What's hidden here, and who went to the trouble of hiding it?*",
   "was": "Unearth Secrets (+INS)"
  },
  {
   "group": "adventure",
   "name": "Hold Your Breath",
   "roll": "No roll",
   "md": "When you **can't safely breathe**, gain **Breath** equal to your Brawn + 2 (+1 if you take a deep breath first).\n\nWhenever you make a Move without safe air, spend 1 Breath. With no Breath left, every Move you make marks 1 Wound.\n\n*What does it feel like when your lungs start to burn? What do you think about to keep going?*",
   "was": "Hold Your Breath"
  },
  {
   "group": "adventure",
   "name": "Search Your Pack",
   "roll": "Agility",
   "md": "When you **try to pull an item from your carrier while in danger or under pressure**, roll Agility. In calm moments, it's free.\n\n@success You have it in hand.\n@threat You have it, but choose 1:\n\n- *The effort is tiring;* take 1 Condition\n- *It draws attention;* the Oracle makes a Move\n- *It's the wrong one;* you grab a different item instead\n\n@failure You don't find it, and the Oracle makes a Move.\n\nIn a fight, swapping a held weapon for another takes a **Ready** Maneuver instead of a roll.\n\n*What do your fingers find first that isn't what you wanted?*",
   "was": "Search Your Pack (+FIN)"
  },
  {
   "group": "battle",
   "name": "Trade Blows",
   "roll": "Brawn or Agility + a fighting training word",
   "md": "When you **attack a foe with a weapon**, roll Brawn or Agility (whichever the weapon uses) with a training word that fits.\n\n- **Melee** is Average (2 {difficulty}).\n- **Ranged** is Easy at #Step, Average at #Room, Hard at #Field and Daunting at #Horizon.\n- A tough foe upgrades Difficulty dice as its stat block says. An armored foe can stop your ᴅᴍɢ with armor Uses whose tag matches your weapon's.\n\n@success You hit: deal your weapon's ᴅᴍɢ in Wounds.\n@threat You hit, but in melee the foe hits you back for its ᴅᴍɢ (that's its attack for the round). At range, choose 1 instead: take 1 Condition (Angry fits), the foe gets an opening (the Oracle makes a soft Move), or you lose or break something.\n@failure You miss, and the Oracle makes a Move. In melee, that's usually the foe's blow landing.\n\nSpend Advantage on a hit:\n\n- **1 {advantage}:** *Opening;* the next #Companion to *Secure an Edge* against this foe adds 1 {boost} die\n- **2 {advantage}:** *Guard yourself;* the foe can't hit you back from this roll, and its warned attack on you doesn't land this round\n- **{triumph}:** *Press the attack;* deal +1 Wound\n\n*Describe the exchange: their blow, your answer. Who's breathing harder?*",
   "was": "Trade Blows (Attack Move)"
  },
  {
   "group": "battle",
   "name": "All Out Attack",
   "roll": "Trade Blows, 1 die upgraded per striker",
   "md": "When you **strike at a weak point that Secure an Edge found**, alone or together, one #Player rolls *Trade Blows* with 1 die upgraded for the weak point. Each #Companion who joins in spends their Action to upgrade 1 more die. Both sides deal ᴅᴍɢ.\n\n@success Deal your weapon's ᴅᴍɢ, +1 Wound for each helper (up to +2). The foe hits back for its ᴅᴍɢ unless you spend 2 {advantage} to stop it.\n@threat As above, and the Threat buys 1 more cost: take 1 Condition, the foe gets an opening (soft Move), or you lose or break something.\n@failure You miss, the foe hits back, and the Oracle makes a Move.\n\nSpend Advantage on a hit: 2 {advantage} to temporarily disable an attack, technique, or trait you know the foe has, or to throw a foe your size into the next hex, if the edge between is open or a doorway.\n\n*Where's the weak point, and what does it look like when you hit it?*",
   "was": "All Out Attack (Attack Move)"
  },
  {
   "group": "battle",
   "name": "Keep Them Busy",
   "roll": "Brawn up close, Agility from afar, Presence to provoke",
   "md": "When you **preoccupy an enemy or hold them off**, say how you do it:\n\n- **Brawn** if you engage them upfront. They might hurt you\n- **Agility** if you harass them from a distance or the shadows. They might trap or trick you\n- **Presence** if you provoke them with loud noises or biting words. They might escalate the situation\n\n@success Choose 2, or choose 1 and avoid their retaliation.\n@threat Choose 1, and they retaliate based on the Stat you rolled.\n\n- *Hold their attention;* they focus on you: their warned attack turns onto you, or onto no one if you're out of reach, and they can't act against anyone else until something changes\n- *Distract, impress, exhaust, or frighten them;* they act accordingly. Exhausted or Afraid fits\n- *Weaken them;* the next time they hit, they deal 1 less ᴅᴍɢ\n\n@failure They overpower or outmaneuver you, and the Oracle makes a Move.\n\n*How do you get their attention, and what does it cost you to keep it?*",
   "was": "Keep Them Busy (+Variable)"
  },
  {
   "group": "battle",
   "name": "Secure an Edge",
   "roll": "Intellect or Willpower, against Average",
   "md": "When you **survey the battlefield or seek an advantage**, say how: roll Intellect to search your memory or scan the place, or Willpower to stay calm and read a foe's moves. If you already know of an advantage from before the battle, state it and count this as a success.\n\n@success Choose 1:\n@threat Choose 1, and the Oracle says how your edge is temporary or complicated.\n\n- *Find a flaw;* you find a weak point. The next attack on that foe this round, by anyone, adds 1 {boost} die per Success left over (up to 3), and the weak point opens the foe to *All Out Attack*\n- *Use your surroundings;* find something useful in the place that you can use to *Aid Another* without taking a Condition\n- *Catch your breath;* find a moment's rest and clear 1 Condition\n\n@triumph You find a true weakness: every attack on that foe is downgraded by 1 for the rest of the fight.\n@failure Your efforts are fruitless and leave you open; the Oracle makes a Move.\n\n*What do you see that they don't? How long before they see it too?*",
   "was": "Secure an Edge (+Variable)"
  },
  {
   "group": "battle",
   "name": "Give Chase",
   "roll": "Brawn to outrun or outlast, Intellect to track",
   "md": "When you **pursue a fleeing target**, say how you do it and roll Brawn to outrun or outlast them, or Intellect to track, predict, or find them. The Oracle sets the Difficulty from their Rank.\n\n@success You catch them, or force a confrontation on your terms.\n@threat You gain ground, but the Oracle chooses 1 (take Exhausted to choose it yourself):\n\n- *One last obstacle;* you're close, but something stands between you and them\n- *They've found refuge or concealment;* you know where they are, but reaching them won't be easy\n- *They turn the tables;* they force a fight right now, on their terms\n\n@failure They escape your immediate pursuit, and the Oracle makes a Move.\n\n*What's in the way: a crowd, a cliff, a locked door? What do you shout after them?*",
   "was": "Give Chase (+Variable)"
  },
  {
   "group": "battle",
   "name": "Protect Another",
   "roll": "No roll",
   "md": "When you **stand between someone and harm**, move into #Touch with them as part of it, and say how you shield them.\n\n**In a fight:** until the next round, attacks that would land on them land on you instead, and the first one deals 1 less ᴅᴍɢ.\n\n**Against any other danger** (a falling beam, a trap, a spell), you take its Wounds and effects instead of them. Make *Face the Odds* to lessen it if you can.\n\n*What do you put between them and harm: your body, your shield, your reputation? Do they thank you, or resent it?*",
   "was": "Protect Another (+Variable)"
  },
  {
   "group": "battle",
   "name": "Recover",
   "roll": "Willpower, against Average",
   "md": "When you **spend your Action to pull yourself together**, or an ally within #Touch, roll Willpower.\n\n@success Clear 1 Condition. Recovering an ally who went down clears 1 of their Wounds instead, and they get back up.\n@triumph Clear all Conditions instead.\n@failure You can't shake it, and the Oracle makes a Move.\n\n*What do you say to yourself, or to them? What do you have to ignore to do it?*",
   "was": "new"
  },
  {
   "group": "battle",
   "name": "Gloss Over a Fight",
   "roll": "The Stat for your part",
   "md": "When **victory is no longer in doubt and everyone agrees to skip the details**, describe your part in the fight and roll the Stat that fits it.\n\n@success Choose 1:\n\n- *Unscathed;* you come out of the fight without a scratch\n- *Take the hit for someone;* take 1 cost from the list below yourself, so that someone else avoids one of theirs; explain how\n\n@threat Choose 1:\n\n- *You take 1 Wound;* describe how\n- *You take 1 Condition;* describe why\n- *You lose or break something;* choose what. The Oracle may ask for more\n- *The fight creates a new complication, cost, or missed opportunity;* the Oracle describes it\n\n@failure Choose 1 from the second list and the Oracle chooses another.\n\n*Tell the fight in one breath: the first blow, the worst moment, and how it ended.*",
   "was": "Gloss Over a Fight (+Variable)"
  },
  {
   "group": "battle",
   "name": "Wrest Control",
   "roll": "Intellect to outthink, the weapon's Stat to overpower",
   "md": "When you **try to take something from an enemy** (an object, a position, authority), say what it is and how:\n\n- **Intellect** if you outthink or outmaneuver them. They might take something from you as well\n- **Your weapon's Stat** if you overwhelm them with force. They might hurt you\n\n@success You take it. Choose 2, or choose 1 and avoid their retaliation.\n@threat You take it. Choose 1, and they retaliate based on the Stat you rolled.\n\n- *Secure it;* they can't reclaim it soon\n- *Take heart;* clear 1 Condition\n- *Overpower them;* if you used force, deal your weapon's ᴅᴍɢ\n\n@failure You don't take it, they retaliate, and the Oracle makes a Move.\n\n*What do you take from them: a weapon, a foothold, a hostage, the high ground?*",
   "was": "Wrest Control (+Variable)"
  },
  {
   "group": "battle",
   "name": "Lay Down Arms",
   "roll": "The Stat the Oracle names",
   "md": "When you **surrender or offer terms to end a fight**, say what you offer and how you make your case. The Oracle names the Stat: Presence to plead or command respect, Intellect to cite law or what they stand to lose, Brawn to prove you're still too dangerous to finish, Willpower to endure their blows and refuse to break, Agility to show empty hands and stay out of reach.\n\nThe fight ends whatever you roll, but it always costs you:\n\n@success You set the terms; choose 1 cost.\n@threat You bargain; choose 1 cost and the Oracle chooses 1.\n@failure They dictate the terms; the Oracle chooses 2 costs.\n\n- *You're taken;* you're captured, imprisoned, or held until someone frees you or wins your release\n- *You give something up;* hand over valuable gear, treasure, or information. Name what it is\n- *You owe them;* you take on a bargain, debt, or promise they can hold you to. Name the terms\n- *You lose standing;* your reputation, #Companions, or place in the world suffers. Name who or what\n\n*Who lowers their weapon first? What do you say that makes them stop?*",
   "was": "Lay Down Arms (+Variable)"
  },
  {
   "group": "camp",
   "name": "Make Camp",
   "roll": "No roll",
   "md": "Once per session, you may spend a few hours resting and describe what each #Player does. You can use all Camp Moves, but the world may worsen each time you *Make Camp*. This is also when you can **Kindle** a Talisman.\n\nWhen you **finish**, clear all your Conditions, and each #Companion eats:\n\n- *Provisions:* clear 1 Wound and its Injury\n- *Hearty Feast:* clear 2 Wounds and their Injuries\n- *Neither:* clear nothing at all, not even Conditions, and take Exhausted\n\nIf you don't need food, you skip the meal without penalty.\n\n*Describe your camp: where you sleep, what you eat, what you talk about by the fire. What sound in the dark makes everyone go quiet?*",
   "was": "Make Camp"
  },
  {
   "group": "camp",
   "name": "Keep Watch",
   "roll": "Intellect or Willpower",
   "md": "When you Make Camp somewhere wild, dangerous, or exposed, or when you ride, travel, or wait for a friend, you may give up some rest to keep watch. Watchers keep Exhausted when camp ends, even though camp clears their other Conditions (unless they don't need sleep). The Oracle may say at any time, \"Something approaches. Which of you is watching?\" Say who; the Oracle describes what they see, and the watcher rolls Intellect to make sense of it or Willpower to stay sharp. Other watchers can Aid.\n\n@success Choose 2.\n@threat Choose 1:\n\n- *Alert others;* your #Companions within #Room are ready when it arrives\n- *Confront it;* get the drop on it in a zone of your choice\n- *Watch carefully;* ask the Oracle any 2 questions about what's coming, as in *Sense Motive*\n\n@failure It gets the drop on you, friendly or otherwise, and the Oracle makes a Move.\n\n*What sound do you decide isn't worth waking anyone for, and are you right?*",
   "was": "Keep Watch (+KNO)"
  },
  {
   "group": "camp",
   "name": "Mull It Over",
   "roll": "No roll",
   "md": "When you ***Make Camp*** **with a problem, decision, or uncertainty weighing on you**, say what's troubling you. When camp ends, choose 1. Unless you chose *Let It Rest*, you take **Torn** after camp clears your Conditions.\n\n- ***Clear Head:*** ask the Oracle what important detail, consequence, or possibility you overlooked\n- ***New Perspective:*** ask another #Player what you should do and why; if you seriously consider it, gain 1 **Depth** with them\n- ***Made Up My Mind:*** declare what you've decided; add 1 {boost} die to your first Move following through\n- ***Let It Rest:*** accept you don't need an answer yet\n\n*Stare into the fire. What piece of the puzzle won't fit?*",
   "was": "Mull It Over"
  },
  {
   "group": "camp",
   "name": "Lose Your Composure",
   "roll": "No roll",
   "md": "Once each time you *Make Camp*, you may willingly lose your composure. Clear 1 Wound and its Injury, and immediately *Gain a* ***Flaw***.\n\n*What do you do when it all comes out: cry, laugh, scream, break something? Who sees it?*",
   "was": "Lose Your Composure"
  },
  {
   "group": "camp",
   "name": "Different Demons",
   "roll": "No roll",
   "md": "When you ***Make Camp***, reflect on how one of your **Flaws** has changed. Replace it with another **Flaw** of your choice, and describe how or why it changed.\n\n*What keeps you awake by the fire? Who notices, and what do they say?*",
   "was": "Different Demons"
  },
  {
   "group": "hardship",
   "name": "Face Death",
   "roll": "Willpower, against Hard, if you Gamble",
   "md": "When you'd **mark a 5th Wound**, you mark nothing more, and you're out of the fight. Choose 1:\n\n- *Go down;* you're **Helpless** and out until the Scene ends, or until an ally *Recovers* you. Gain a **Flaw** that fits\n- *Gamble with Death;* roll Willpower against Hard (3 {difficulty}). On a success, clear 1 Wound and its Injury and keep acting. On a failure you go down. On a {despair}, you'll die before this Scene ends; you say when, and what your last words are\n- *Bargain with Death;* clear 1 Wound and its Injury and keep acting, and say what death asks of you. The Oracle can ask for more, and says how soon it comes to collect\n- *Go Out in a Blaze of Glory;* briefly take control of the Scene, describe one last deed you accomplish, then die\n\nWhile Helpless, any Wound you take kills you.\n\n*Picture what lies past death for your character. Does death take a shape: kind, cruel, bored, curious?*",
   "was": "Face Death"
  },
  {
   "group": "hardship",
   "name": "Reach Your Limit",
   "roll": "No roll",
   "md": "When you **take your 4th Condition** (Prone, Pinned, Hidden, Unprepared, Encumbered and Helpless don't count), clear all your Conditions, then choose and act out one of these outbursts. Each lists Flaws that might fit it:\n\n- *Distracted:* wander off alone or miss something relevant (Compulsion, Gambler, Addiction, Detachment)\n- *Paranoid:* distrust your #Companions or act on a threat that may not be there (Paranoia, Fearful, Phobia, Withdrawal)\n- *Frustrated:* lash out or break something important (Savage, Detachment, Abusive, Masochistic)\n- *Overwhelmed:* shut down, freeze, or flee from the situation (Withdrawal, Hopeless, Phobia, Fearful)\n- *Insecure:* overcompensate or harshly criticize someone (Guilt, Greed, Selfish, Avarice)\n- *Fatigued:* collapse or give up when it matters (Hopeless, Withdrawal, Gluttony, Addiction)\n- *Hurt:* refuse to go on, or push on recklessly despite your Wounds (Fearful, Phobia, Withdrawal, Addiction)\n\nIf your outburst isn't extreme enough, the Oracle may ask you to go further. Afterward, *Gain a* ***Flaw*** that befits it. Nothing locks.\n\n*Describe the outburst: what you say, what you break, who sees it. Who do you owe an apology?*",
   "was": "Reach Your Limit"
  },
  {
   "group": "hardship",
   "name": "Take a Breather",
   "roll": "No roll",
   "md": "When you **spend a few minutes resting quietly in a safe spot**, choose 1:\n\n- *Collect yourself;* clear 1 Condition\n- *Something of your own;* choose a unique option granted by something you have, like a Path, an item, a Domain card, or a class\n\nYou can also **Kindle** a Talisman you hold. You can't benefit from this Move again until things meaningfully worsen or change.\n\n*Where do you sit, and what do you do with your hands while you rest?*",
   "was": "Take a Breather"
  },
  {
   "group": "hardship",
   "name": "Tend Wounds",
   "roll": "Intellect, against Average",
   "md": "When you **spend a few minutes in a safe place cleaning, binding, or treating someone's wounds**, spend 1 Use of Medicine and roll Intellect.\n\n@success Clear 1 Wound and its Injury.\n@triumph Clear 1 more.\n@failure The Use is spent, and nothing heals.\n\nYou can't benefit from this Move again until the wounds meaningfully worsen or circumstances change.\n\n*How bad is it up close? What do they say through gritted teeth while you work?*",
   "was": "Tend Wounds"
  },
  {
   "group": "hardship",
   "name": "Treat an Injury",
   "roll": "No roll",
   "md": "When you **try to heal a Wound and its Injury early**, describe how you do it. The Oracle tells you whether that's enough or what else is required: more Medicine, a healer, something you must find or do, or time to rest.\n\n*What does it look like, and what does it feel like to fix it? Does it heal clean, or leave a mark?*",
   "was": "Treat a Debility"
  },
  {
   "group": "hardship",
   "name": "Gird Your Mind",
   "roll": "Willpower, against the force compelling you",
   "md": "When **you're compelled to act against your will**, you can obey, or resist and roll Willpower. The Oracle sets the Difficulty from whatever compels you.\n\n@success You break free and act as you wish.\n@threat Choose 1:\n\n- *Last-second turn;* begin acting as compelled, but stop or divert yourself at the last moment\n- *Hurt yourself to regain control;* take 1 Wound\n\n@failure Choose 1:\n\n- *Tear yourself free;* take 1 Wound, take Torn, *Gain a* ***Flaw*** that befits it, and do something drastic to regain control\n- *Give in;* give in completely. You regain control later, having done things beyond your recollection or control\n\n*What's pulling at you, and what does it promise? What do you hold onto to stay yourself?*",
   "was": "Gird Your Mind (+INS)"
  },
  {
   "group": "hardship",
   "name": "Steel Yourself",
   "roll": "Willpower",
   "md": "When you **steel yourself against pain, fear, or despair** and force yourself onward, roll Willpower.\n\n@success You hold firm; clear Afraid.\n@triumph Also choose 2:\n\n- *Reforged:* remove 1 **Flaw**\n- *Second Wind:* clear 2 Conditions\n- *Clear Head:* add 1 {boost} die to your next roll\n- *Unshaken:* you don't need to *Steel Yourself* or *Gird Your Mind* for the rest of the Scene, and can't be frightened until it ends\n\n@threat You hold, but take 1 Condition.\n@failure You break; choose 1:\n\n- *Panic:* flee until the source is no longer present\n- *Frozen:* lock up until something extreme snaps you out of it, or you take a Wound\n- *Fury:* fly into an uncontrolled rage until the threat is gone\n- *Fracture:* gain a **Flaw**\n- *Shaken:* take Afraid\n\n*What do you tell yourself to keep standing? Whose face do you think of?*",
   "was": "Steel Yourself (+INS)"
  },
  {
   "group": "hardship",
   "name": "Weather It",
   "roll": "Brawn against poison, sickness and cold; Willpower against curses",
   "md": "When **a hazard would give you a Condition or a Wound** (poison, sickness, cold, fire, a curse), roll Brawn to shrug off the body's harm or Willpower to resist the mind's. The Oracle sets the Difficulty from the hazard, and a Talisman that guards against it can add {boost} dice.\n\n@success It does nothing to you.\n@threat You take the Condition, but not the Wound.\n@failure You take all of it.\n\n*Where does it hit you first? What does your body do to fight it off?*",
   "was": "Weather It (+Ward)"
  },
  {
   "group": "hardship",
   "name": "Face Desolation",
   "roll": "Willpower, against Hard",
   "md": "When **a Condition you already have would mark a Wound**, mark the Wound, then roll Willpower against Hard (3 {difficulty}).\n\n@success You hold yourself together. Just the Wound.\n@threat Choose 1: act out an outburst from *Reach Your Limit*, or take Torn.\n@failure You break. The Oracle chooses an outburst from *Reach Your Limit* for you to act out.\n\n*What can't your character stop seeing or hearing? Who notices first, and what do they do about it?*",
   "was": "Face Desolation (+INS)"
  },
  {
   "group": "personal",
   "name": "Comfort or Support",
   "roll": "No roll",
   "md": "Once per session, after you offer comfort or support to another #Player, answer these questions:\n\n- Did you take an action that changed your Relationship or Bond, or directly address something that had come between you?\n- Did either of you reveal a previously unknown part of your Struggle?\n- Did supporting them require you to accept a risk, give something up, or suffer a consequence?\n\nFor each \"Yes\", the comforted chooses one: clear 1 Condition, gain 1 **Depth** to their Relationship with the comforter, or have the comforter clear 1 Condition. They can choose an option more than once.\n\n*Describe the scene: where you are, what you say or do, and what they finally let you see.*",
   "was": "Comfort or Support"
  },
  {
   "group": "personal",
   "name": "Forge a Bond",
   "roll": "No roll",
   "md": "When two #Beings have their maximum **Depth** in a Relationship (normally 3), clear both tracks, then choose one:\n\n- **Establish or Reinforce the Bond.** If you don't already share a Bond, choose any normal Bond's Core Move and gain it together. If you already share a Bond, gain 1 Bond Move from any Bond type whose Core Move you already share, or gain another Core Move to unlock that Bond type\n- **\"How are you really feeling?\"** Ask each other at least one question about your character's thoughts, feelings, or motivations. If both answer truthfully, each marks 1 **Experience** or clears 1 Wound and its Injury\n\nA pair of #Players can have no more than 4 Bond Moves in total. If you would gain a fifth, replace 1 of your current Bond Moves. If you replace a Core Move, also replace any Bond Moves that require it.\n\n*What do you each promise, out loud or not?*",
   "was": "Forge a Bond"
  },
  {
   "group": "personal",
   "name": "Level Up",
   "roll": "No roll",
   "md": "When you **mark your 5th Experience box**, clear the track and *Level Up*: add 1 to your Level and take that Level's row on your class's level table. Every Level also adds 1 rank to a training word, or gives you a new training word at rank 1. Your Wounds never go up.\n\n*What did this level teach you? Show it: a new habit, a new scar, a new way of standing.*",
   "was": "Level Up"
  },
  {
   "group": "personal",
   "name": "Reveal Your Struggle",
   "roll": "No roll",
   "md": "When you ***Make Camp*** **while you carry an Injury**, or when you *Level Up*, you may confess a new, terrible truth about your #Player's Struggle. If you do, reveal a new Struggle or add a new detail to one already revealed. If you made it at camp, clear 1 Wound and its Injury.\n\nYou can only have one revealed Struggle at a time. When your revealed Struggle is resolved, *Level Up* (keeping marked Experience), erase the Struggle, and lose both its Benefit (+) and Drawback (-).\n\n*Where are you when it comes out, and who hears it first?*",
   "was": "Reveal Your Struggle"
  },
  {
   "group": "personal",
   "name": "End the Session",
   "roll": "No roll",
   "md": "This is a Move: make it every time you **reach the end of a session**. #Players answer these questions together:\n\n- **#Players:** did any of us add **Depth** to a Relationship?\n- **#Players:** did we defeat a dangerous threat, explore a new and important location, or find a memorable treasure?\n- **#Players:** did we learn something new and important about the world or a #Nonplayer?\n\nFor each \"Yes\", every #Player marks 1 **Experience** (5 boxes fill a Level). Then the #Players answer the Group Playbook questions together:\n\n- **#Players:** did our group win a fight, finish a job, or survive a danger that needed every one of us to pull it off?\n- **#Players:** did our group act on what it stands for, or change because of it?\n\nFor each \"Yes\", the Oracle ticks 1 Progress on the Group Playbook. Then each #Player answers these alone:\n\n- **Each #Player:** did one of your Flaws influence your actions or choices?\n- **Each #Player:** did you act on your Drive?\n- **Each #Player:** did you confront, deepen, or reveal something about your Struggle?\n\nIf you answer \"Yes\" to any of these, clear 1 Wound and its Injury.\n\n*What's the image everyone takes home from tonight? What's left hanging for next time?*",
   "was": "End the Session"
  },
  {
   "group": "personal",
   "name": "Return to Adventure",
   "roll": "The Stat for what you did",
   "md": "When you **return after being away for a session or more**, explain what you were up to in the meanwhile, then roll the Stat that fits: Brawn if you fought or broke free, Agility if you fled or slipped in somewhere, Cunning if you stole or lied, Intellect if you investigated or built something, Willpower if you went on a spiritual journey or endured something, Presence if you made friends, joined a group, or bought something.\n\n@success Your time away was prosperous; choose 3.\n@threat It was challenging; choose 2.\n@failure It was perilous; choose 1.\n\n- *No trouble follows you back;* if you don't choose this, the Oracle says what does\n- *You grew more capable;* mark 2 **Experience**\n- *You found something valuable;* gain 25 Coins\n- *You found an opportunity;* it's tied to what you were doing, and the Oracle says what it is\n- *You worked through something;* clear 1 Wound and its Injury\n\nWhatever you roll, the Oracle then describes the circumstances of your return.\n\n*Where have you been? Who did you meet, and what did you bring back with you?*",
   "was": "Return to Adventure (+Variable)"
  },
  {
   "group": "project",
   "name": "Craft & Repair",
   "roll": "No roll",
   "md": "When you **craft or repair an object**, tell the Oracle what you want it to be capable of. The Oracle tells you a number of requirements (1-4, based on how ambitious it is) from the following (filling in the blanks or making choices when needed):\n\n✦ First you must ___________\n✦ It's going to take days/weeks/months\n✦ It will require ___________\n✦ You'll need a specialized tool or station: ___________\n✦ The result will be unreliable or limited\n✦ You and your #Companions will risk ___________\n✦ You'll need help from ___________\n✦ You'll have to give up ___________ to do it\n\nOnce all requirements are fulfilled, the object is crafted or repaired.\n\n*What does your workspace look like, and what goes wrong before it goes right? What do you add that makes it yours?*",
   "was": "Craft & Repair"
  },
  {
   "group": "project",
   "name": "Find an Answer",
   "roll": "No roll",
   "md": "When you **investigate a question or problem**, tell the Oracle what you're trying to learn. The Oracle tells you a number of requirements (1-4, based on how obscure it is) from the following (filling in the blanks or making choices when needed):\n\n✦ First you must ___________\n✦ It's going to take days/weeks/months\n✦ It will require access to ___________\n✦ You'll need to acquire ___________\n✦ The answer will be incomplete or uncertain\n✦ You and your #Companions will risk ___________\n✦ You'll need help from ___________\n✦ You'll have to give up ___________ to learn it\n\nOnce all requirements are fulfilled, the Oracle tells you truthfully what you learn, including what must be done if you were seeking a solution.\n\n*Where do you look: dusty archives, a drunk's memory, the stars? What do you find that you weren't looking for?*",
   "was": "Find an Answer"
  },
  {
   "group": "project",
   "name": "Perform a Ritual",
   "roll": "No roll",
   "md": "When you **draw on a font of magical power** (an object, person, or place) to create an effect, tell the Oracle what you're trying to achieve. The Oracle tells you a number of requirements up to the effect's ᴍᴀɢ (min 1) from the following (filling in the blanks or making choices when needed):\n\n✦ First you must ___________\n✦ It's going to take days/weeks/months\n✦ It will require ___________\n✦ The effect will be unreliable or limited\n✦ You and your #Companions will risk ___________\n✦ You'll need help from ___________\n✦ You'll have to destroy ___________ to do it\n\nOnce all requirements are fulfilled, the ritual is complete and the magical effect takes place.\n\n*Describe the ritual: the circle, the words, the offering. What answers, and how do you know it's listening?*",
   "was": "Perform a Ritual"
  },
  {
   "group": "project",
   "name": "Study a Book",
   "roll": "No roll",
   "md": "When you **spend a Scene reading a Book item**, and you aren't too distracted (light tasks like walking or eating are fine, but fighting or fleeing aren't), you gain its benefit when the Scene ends.\n\nYou can only Study one Book per Scene.\n\n*Where do you read it, and what's written in the margins? What line do you read twice?*",
   "was": "Study a Book"
  },
  {
   "group": "downtime",
   "name": "Enjoy Downtime",
   "roll": "No roll",
   "md": "When the Oracle gives the #Members time in a safe place, the Oracle sets a **Downtime** budget for each of you. Spend it on any of the Downtime activities below. Every Project Move can be worked on during Downtime alongside other activities.\n\nThese are always free during Downtime:\n\n- *Heal:* clear all Wounds, their Injuries, and all Conditions\n- *Regroup:* with the other #Members, swap any of your group's **Enabled Specialties** for others it owns\n- *Swap Cards:* swap any Domain cards in your loadout for others you meet the Level for\n- *Swap Talismans:* stop Kindling a Talisman and Kindle another you carry\n\n*What does a quiet day look like for your character? What do they do when nobody needs them?*",
   "was": "Enjoy Downtime"
  },
  {
   "group": "downtime",
   "name": "Carouse (1 Downtime)",
   "roll": "No roll",
   "md": "Pay 25 Coins; clear 1 Condition or gain 1 **Depth** with a #Companion present. Pay 100 to clear 1 Wound and its Injury instead.\n\n*Where's the party, who's buying, and what do you wake up regretting?*",
   "was": "Carouse (1 Downtime)"
  },
  {
   "group": "downtime",
   "name": "Practice (Varies)",
   "roll": "No roll",
   "md": "Learn or sharpen a skill: add 1 rank to a training word (max 5), or gain a new training word at rank 1. The Oracle sets the time and cost.\n\n*What do you practise until your hands ache? Who's watching?*",
   "was": "Practice (Varies)"
  },
  {
   "group": "downtime",
   "name": "Retrain (2 Downtime)",
   "roll": "No roll",
   "md": "With the Oracle's agreement, swap one of these for another you qualify for, keeping your Class:\n\n- One **Talent**\n- One of your **Domains** (cards from the old Domain leave your loadout)\n- One **Path** and the Moves you took from it\n- One training word (keep its rank) or one personality word\n\nYou can Retrain once per Downtime.\n\n*What did you let go of, and what replaced it?*",
   "was": "Retrain (2 Downtime)"
  },
  {
   "group": "downtime",
   "name": "Seek Treatment (Varies)",
   "roll": "No roll",
   "md": "Pay 50+ Coins to clear 1 Wound and its Injury, or treat another problem. A **Critical** Injury that outlasted its Wound takes a master healer: 4 Downtime and 500 Coins to clear it early.\n\n*Who treats you, and how much does it hurt? What do they tell you to stop doing?*",
   "was": "Seek Treatment (Varies)"
  },
  {
   "group": "downtime",
   "name": "Train (4 Downtime)",
   "roll": "No roll",
   "md": "Pay 100 Coins to mark 1 **Experience**.\n\n*Who teaches you, and what do they make you do over and over?*",
   "was": "Train (4 Downtime)"
  },
  {
   "group": "downtime",
   "name": "Unwind (1 Downtime)",
   "roll": "No roll",
   "md": "Pay 100 Coins to clear all your Conditions.\n\n*What do you do just for yourself? What's the small joy nobody else knows about?*",
   "was": "Unwind (1 Downtime)"
  },
  {
   "group": "downtime",
   "name": "Do Your Homework (1 Downtime)",
   "roll": "No roll",
   "md": "Make the **Do Your Homework** Move about a place you plan to explore. You can only do this once per place until something about it meaningfully changes.\n\n*Whose door do you knock on, and what did you have to trade to get in?*",
   "was": "Do Your Homework (1 Downtime)"
  },
  {
   "group": "downtime",
   "name": "Procure (Varies)",
   "roll": "No roll",
   "md": "Pay Coins to repair, buy, or hire; the Oracle sets prices.\n\n*Who are you buying from, and what makes you think they're honest? What do they ask about you?*",
   "was": "Procure (Varies)"
  },
  {
   "group": "downtime",
   "name": "Relax (2 Downtime)",
   "roll": "No roll",
   "md": "Pay 100 Coins to *Make Camp* without its usual risks.\n\n*What finally lets your shoulders drop? Who do you spend it with?*",
   "was": "Relax (2 Downtime)"
  },
  {
   "group": "downtime",
   "name": "Resupply (1 Downtime)",
   "roll": "No roll",
   "md": "Pay 25 Coins per item to refresh its Uses. The 1 Downtime covers all of them.\n\n*Which shop do you trust, and what does the shopkeeper know about you?*",
   "was": "Resupply (1 Downtime)"
  },
  {
   "group": "downtime",
   "name": "Seek Help (Varies)",
   "roll": "No roll",
   "md": "Work on a **Flaw**; the Oracle sets what it takes. This may take several Downtimes. When it's done, remove the Flaw.\n\n*Who do you go to, and what does it cost you to ask? What do they see in you that you couldn't?*",
   "was": "Seek Help (Varies)"
  },
  {
   "group": "reference",
   "name": "The Dice",
   "roll": "Reference",
   "md": "Build a pool and roll it all at once:\n\n1. **Stat and training:** roll {ability} dice equal to the higher of your Stat and training rank, and upgrade as many as the lower to {proficiency} dice.\n2. **Personality:** a word that fits adds 1 {boost} die.\n3. **Help and harm:** help and a good plan add {boost}; cover, Conditions and Injuries add {setback}.\n4. **Difficulty:** Simple 0, Easy 1, Average 2, Hard 3, Daunting 4, Formidable 5 {difficulty} dice. Danger upgrades them to {challenge}.\n\nCancel {success} with {failure} and {advantage} with {threat}. At least 1 {success} left is a success. {triumph} counts as a Success and something great happens; {despair} counts as a Failure and something terrible happens. Neither is ever cancelled.\n\nThreat left over on a success buys the Move's costs: you choose 1, and with 3 or more Threat the Oracle chooses a second. A Move with no cost list leaves the Threat for the Oracle to spend. Where a Move says \"choose\", spend 2 {advantage} for one more pick.",
   "was": "Rolls & Results"
  },
  {
   "group": "reference",
   "name": "Your Turn",
   "roll": "Reference",
   "md": "Each round you get **1 Action** and **1 Maneuver**, in either order. You can trade the Action for a second Maneuver, never more than 2.\n\n**1 Action**, which you roll:\n- Attack (*Trade Blows* or *All Out Attack*)\n- Use any other Move\n- Trade it for a second Maneuver\n\n**1 Maneuver**, no roll:\n- Move a hex, cross a link, or engage or leave a foe\n- Aim: +1 {boost} on your next attack\n- Take Cover: ranged hits on you deal 1 less ᴅᴍɢ\n- Ready or stow a weapon or item\n- Interact with something nearby\n- Stand up\n- Patch Up a #Companion's Injury\n- Assist: +1 {boost} on a #Companion's next roll\n\nDropping Prone is free.\n\n**Ranged attacks** need a line of fire: engaged Average, your hex Easy, the next hex Average, 2 hexes Hard, 3 or more Daunting. Melee is Average.\n\n**Before you act,** the Oracle warns what every enemy is about to do. Whatever you don't stop lands at the end of the round.",
   "was": "new"
  },
  {
   "group": "reference",
   "name": "Positions",
   "roll": "Reference",
   "md": "- **Hexes:** the Oracle builds a map of named hexes, one area each, on the Battle tab or on paper. Everyone puts a token in one.\n- **Edges:** open (move, shoot), doorway (move, shots +1 {setback}), window (both Maneuvers to climb, shoot), thin wall (no moving; only an attack that can punch through, +2 {setback}), wall (nothing).\n- **Links:** stairs, ladders and trapdoors join hexes that don't touch. 1 Move, no line of fire.\n- **Engaged:** tokens locked together in a hex are in melee (#Touch). Leaving melee takes a Move Maneuver, and the foe you leave can still land its warned attack on you unless you *Break Away*.\n- **Ranges:** engaged #Touch (ranged Average), same hex #Step or #Room (ranged Easy), next hex #Field (ranged Average), 2 hexes #Horizon (ranged Hard), 3 or more or off the map #Horizon (ranged Daunting). Ranged attacks need a line of fire. The Battle tab shows it all.\n- **Cover and ground:** partial cover adds 1 {setback} die to #Players' ranged attacks on anyone in that hex, and ranged attacks that land on #Players in it deal 1 less ᴅᴍɢ. Full cover stops ranged attacks from outside and blocks line of fire through. Rough ground costs 1 more Move to enter.\n- **Every round,** the Oracle reads the map out loud before the #Players plan. Keep your sheet's Position line up to date.",
   "was": "Ranges & Moving, Cover"
  },
  {
   "group": "reference",
   "name": "ᴅᴍɢ and Armor",
   "roll": "Reference",
   "md": "- ᴅᴍɢ is flat. A hit marks **Wounds equal to the weapon's ᴅᴍɢ**: most weapons ᴅᴍɢ 1, heavy ones ᴅᴍɢ 2. Extra Successes don't add Wounds; Triumph, Despair and some weapon qualities do.\n- **Armor** has Uses and tags. Spend 1 Use of armor whose tag matches the attack's tag to stop 1 ᴅᴍɢ.\n- Every Wound brings an **Injury**, rolled on the attack tag's table. Its Wound box sets how bad it is.",
   "was": "ᴅᴍɢ, Toughness & Mitigation"
  },
  {
   "group": "reference",
   "name": "Weak to and Resists",
   "roll": "Reference",
   "md": "- **Weak to:** an attack that hits a weakness is downgraded once: a {challenge} becomes a {difficulty}, or remove a {difficulty}.\n- **Resists:** an attack that hits a resistance is upgraded once.",
   "was": "Resilience & Vulnerability"
  },
  {
   "group": "reference",
   "name": "Wounds and Conditions",
   "roll": "Reference",
   "md": "- **Wounds:** 4 boxes, each with an Injury. A 5th Wound means *Face Death*.\n- **Conditions:** Angry, Exhausted, Ashamed, Afraid and Torn clear with Advantage, Recover, your Drive, Take a Breather or Make Camp. Prone, Pinned, Hidden, Unprepared, Encumbered and Helpless end only their own way. Taking one you already have marks 1 Wound. A 4th of the first kind means *Reach Your Limit*.\n- Nothing locks.",
   "was": "Stress, Conditions & Debilities"
  },
  {
   "group": "reference",
   "name": "Scenes, Camps & Sessions",
   "roll": "Reference",
   "md": "- **Scene:** one stretch of action in one place: a fight, a chase, a talk. *Once per Scene* refreshes when a new one starts.\n- **Round:** in a fight, the Oracle's warnings, the #Players' turn, then what lands and the Clocks ticking.\n- **Camp:** one *Make Camp*, at most once per Session. It refreshes once-per-Camp and once-per-Scene effects.\n- **Session:** one night of play. *End the Session* refreshes once-per-Session, Camp, and Scene effects.\n- **Downtime:** time away from danger, spent through *Enjoy Downtime*.",
   "was": "Scenes, Camps & Sessions"
  },
  {
   "group": "reference",
   "name": "Magnitude (ᴍᴀɢ)",
   "roll": "Reference",
   "md": "Magnitude (ᴍᴀɢ) is a spell's overall power. The Oracle has the final say on a spell's ᴍᴀɢ, based on the effect's severity, target, range, duration, area, and similar factors. Use these as a guide:\n\n**ᴍᴀɢ 0 —** Minor magic (cantrips, orisons, rote spells) that even beginners can do. It's the equivalent of 5e's Spell Level 0, and you could do much of it without magic at all. **Examples:** shoot a magical dart (1d4 ᴅᴍɢ); heal scratches and bruises (1d4 HP restored); speak across a room; summon a tiny sprite; read someone's current emotions; charm someone distracted or exhausted; induce a light, fitful sleep; slow a fall; turn someone invisible for a few seconds; repair ordinary wear and tear.\n\n**ᴍᴀɢ 1 —** Basic magic that ordinary practitioners do often, equal to 5e's Spell Levels 1 and 2. Doing the same without magic takes real effort or coordination. **Examples:** shoot an acid arrow (1d6 ᴅᴍɢ); heal deep cuts (1d6 HP restored); speak across a town; summon a sly imp; read someone's surface thoughts; charm an ordinary person; induce a deep but ordinary slumber; float up to Room; turn someone invisible for a few minutes; create a mundane item from raw materials.\n\n**ᴍᴀɢ 2 —** Skilled magic that strains most practitioners; only experts do it reliably. It's equal to 5e's Spell Levels 3 and 4, and doing it without magic would take extreme effort, tools, time, or training. **Examples:** shoot an explosive fireball (1d8 ᴅᴍɢ); heal broken bones (1d8 HP restored); speak with a ghost or spirit; summon an elemental servant; read someone's secret desire; charm a guarded or hostile mind; induce sleep that lasts until the next day; fly for a few minutes; turn someone invisible for an hour; conjure a mundane item out of thin air.\n\n**ᴍᴀɢ 3 —** Advanced magic that only masters can cast. It's equal to 5e's Spell Levels 5 and 6, and it would be nearly impossible without magic. **Examples:** call down a crushing bolt of force (1d10 ᴅᴍɢ); restore someone on the verge of death (1d10 HP restored); speak across a country; summon a demonic guardian; control a weakened mind; induce a week-long slumber; fly for a few hours; turn someone invisible for the rest of the day; transform a creature into another similar one.\n\n**ᴍᴀɢ 4 —** Master magic that takes a lifetime to reach. It's equal to 5e's Spell Levels 7 and 8. **Examples:** emit a cloud of gas that poisons all who breathe it (1d12 ᴅᴍɢ); mend a body that has been shattered (1d12 HP restored); communicate with another realm of existence; summon a fiendish lord; control a guarded mind; induce a year-long slumber; fly for a day; create a door to another dimension; lift a boulder or small house with your mind; teleport a few kilometers.\n\n**ᴍᴀɢ 5 —** Mythical magic that only the best of the best can cast; most people need to *Perform a Ritual* instead. It's equal to 5e's Spell Level 9, and these feats are often only heard about in stories and legends. **Examples:** utter a forbidden word of power that kills instantly or deals 1d12+1d6 ᴅᴍɢ; resurrect a #Being from the dead; communicate through time and space; summon a monstrous behemoth; control an alien mind; induce an eternal slumber; fly forever; create a magic item or Artifact; teleport yourself and your #Companions anywhere in the world.\n\n*When your magic is big, what does the world do in answer? Does the air change, do animals go quiet, does someone far away feel it?*\n\n*Second edition note: the ᴅᴍɢ dice and HP in these examples are still v1.86 numbers. They change when spells are reworked; until then the Oracle converts them to Wounds.*",
   "was": "Magnitude (MAG)"
  }
 ],
 "archivedMoves": [
  "Push Yourself",
  "Face a Setback",
  "Take Up a Quest (+PRE)",
  "Reach a Milestone",
  "Complete a Quest",
  "Abandon a Quest",
  "In Control & On the Back Foot",
  "Spending Hope",
  "Bloodied",
  "Afflictions, Wards & Resists"
 ]
};
