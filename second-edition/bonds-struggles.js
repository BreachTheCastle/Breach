/* Brightheart second edition: Bond and Struggle Moves reworded for the narrative dice.
   Same Moves and same effects as v1.86; only the old dice and resource words are swapped
   (see "Reading an old Move"). extras.js lays these over the live rules.js text.
   Moves not listed here keep their v1.86 text, which already works with the new rules. */
window.BH2E_BS = {
  bonds: {
    "Bitter Allies": {
      "Sabotage": "When you indirectly work against your bondmate, you may add a complication to their Move or add 1 {setback} die to one of their rolls. If you do, clear **1 Condition**.",
      "Lay Into Them": "After you argue with your bondmate, roll Influence against Average and add 1 {boost} die for each Yes:\n\n- Did you put most of the blame on them?\n- Did you insult their Conflict?\n- Do you feel you won?\n- Are you Making Camp?\n\n@success Clear **2 Conditions**, or **1 Condition** and gain **1 Depth** with them.\n@threat Clear **1 Condition**.\n@failure They take **1 Condition** or lose **1 Depth** with you, their choice.",
      "I Can't Be the Only One": "When you **Sense Motive**, you may also ask: “How do you feel about my bondmate?” If they dislike your bondmate more than you, clear **1 Condition**.",
      "The Lesser Evil": "When you put your disdain aside to work toward a common goal, spend **1 Depth** with your bondmate. Until the Scene ends, your rolls toward that goal count one step better: a failure becomes a success with Threat left over, and a success with Threat left over becomes a clean success."
    },
    "Business Partners": {
      "Open for Business": "You jointly own a venture. Name it above. When you spend 2 Downtime to tend it, roll Influence against Average and add 1 {boost} die for each Business Partners Move you have.\n\n@success Choose 2.\n@threat Choose 1.\n@failure The Oracle adds a complication.\n\n- You each add 1 {boost} die to your next roll.\n- You both mark **1 Experience**.\n- Learn a lead, rumor, or buyer.\n- Gain **25 Coins**.",
      "Hostile Takeover": "When a rival, creditor, or authority threatens your venture, you may both take **1 Condition** and call in everything. The Oracle says what you save, and what it costs. Once used, you cannot use this again until you **Level Up**.",
      "Read the Market": "At any time, you may ask the Oracle, “What is the best way to make money here?” They answer honestly. If you act on it together, you each add 1 {boost} die to your next roll and the venture grows."
    },
    "Comrades in Arms": {
      "Back to Back": "**When you Aid your comrade when they attack**, you may choose one (or none):\n\n- Take 1 Wound instead of another **Aid Another** cost\n- Instead of choosing an option, strike together: if they hit, add your weapon's ᴅᴍɢ to theirs.",
      "Killer Combo": "When you roll a Triumph on an **attack with your comrade's Aid**, you also get 2 {advantage} to spend on the hit."
    },
    "Enthusiasts": {
      "Great Minds": "When you **Recall Lore about your Interest**, if your fellow enthusiast could answer “Yes” to a question, then you can too, even if they aren't nearby. On a Triumph, your bondmate may answer instead of the Oracle."
    },
    "Parent & Child": {
      "Because I Said So": "*Once per session*, the Parent Figure may give the Child an order the Child would reasonably obey. If the Child follows it, they add 1 {boost} die to the roll and the Parent Figure clears **1 Condition**. If the Child defies it, the Child marks **1 Experience** and the Parent Figure takes **1 Condition**.",
      "Proud Of You": "When the Child succeeds at something they were afraid to try, the Parent Figure adds 1 {boost} die to their next roll. When the Parent Figure succeeds at something to protect the Child, the Child marks **1 Experience**.",
      "Home Cooking": "When you **Make Camp** together, the Parent Figure may say they did something special for everyone: a meal, a lullaby, a story. You both clear **1 Wound**. The Parent Figure may take **1 Condition** to give the same benefit to all #Companions available to them.",
      "Over My Dead Body": "When the Child must **Face Death**, the Parent Figure may arrive in the scene by taking **1 Condition**. If they do, they add 1 {boost} die to any roll to protect the Child until the Scene ends, and the Child adds 1 {boost} die if they *Gamble with Death*."
    },
    "Remembrance": {
      "Executor of Wills": "Write down a goal that mattered to your former bondmate. While pursuing it, you may Aid yourself and choose this Aid benefit:\n\n- If this Move deals ᴅᴍɢ to an enemy, deal +1 ᴅᴍɢ.",
      "As I Remember You": "When you **Perform a Ritual** to summon or resurrect your former bondmate, roll Willpower against Average and add 0 to 3 {boost} dice by the sacrifice's scale (Oracle's call).\n\n@success They return as you wished.\n@threat They return, but choose 1: they stay only until you next **Make Camp**, or they are exactly as you remember them and the Oracle plays them as a new #Nonplayer.\n@failure Something horrifying returns, and the Oracle makes a Move.",
      "Let It Pour": "*Once per Scene*, when you let your grief show (talk to them, dwell on a Memory, cry, lash out), clear **1 Condition**."
    },
    "Rivals": {
      "Always a Competition": "When you start each session, neither of you **has the Upper Hand**. When you **End the Session**, whoever has the Upper Hand marks 1 Experience. Between the two of you, only one can have the Upper Hand at a time.\n\nWhen you **pull off an impressive feat or dangerous trick**, ask your rival if they agree. If they do, gain the Upper Hand. If they don't, either add 1 {boost} die to your next roll or erase 1 Depth with them to gain the Upper Hand anyways (your call).",
      "I Can Do That": "When you Aid your rival by copying their actions, instead of giving them a {boost} die you may roll the same approach at the same time. If you have more Successes left over, they can use your result instead and you have the Upper Hand.",
      "Try to Keep Up": "When you **gain the Upper Hand**, you may taunt your rival to clear a Condition. If you do, they add 1 {boost} die to their next roll."
    },
    "Romantic Partners": {
      "Always on My Mind": "Once per session each, you can **wonder dreamily about your lover** to gain the benefit of an **Aid Another** from them at no cost: 1 {boost} die on a roll, or doing it more effectively.",
      "Let Me Tell You All About Them": "When you **wax poetically about your lover to a #Nonplayer**, you can **Pull Strings** rolling your Depth with your lover in place of Influence."
    },
    "Siblings": {
      "Look Out For Each Other": "When **your sibling is about to take 1 Condition or a Wound**, if it makes sense in the fiction, you can take the Condition or the Wound instead.",
      "Push Your Buttons": "When you **try and convince your sibling to do something they don’t want to**, they can clear a Condition if they reluctantly go along, or take 1 Condition if they don’t."
    },
    "Student & Teacher": {
      "Words of Wisdom": "Once per session, when **the Teacher gives advice or guidance to the Student**, the Teacher says what the Student should do. If the Student accepts, their first roll in pursuit of it adds 1 {boost} die. If the Student rejects it, the Teacher takes 1 Condition but the Student clears one. Either way, if the Student later achieves it, the Student marks 1 Experience and the Teacher clears a Condition.",
      "The Sincerest Form of Flattery": "When **the Teacher Senses Motive**, they may always ask the Student one additional question, even if they're Sensing another. When **the Student imitates a mannerism or ability from the Teacher**, the Student may take 1 Condition to gain access to one of the Teacher's Moves for the rest of the scene (Student's call)."
    },
    "Troublemakers": {
      "Pull a Prank": "*Once per session*, after you accomplish something primarily for entertainment, mischief, or chaos, choose 1. If your bondmate helped, they choose 1 as well.\n\n- **Spectacular:** Clear **1 Condition**.\n- **Dangerous:** Everyone within #Step, except you and your bondmate, takes 1 Wound. The Oracle may extend the area if the prank would reasonably affect something larger.\n- **Distracting:** Create an opportunity while everyone is distracted."
    },
    "Worshipper & Deity": {
      "Altar of the Heart": "When you End the Session, if you aided your deity's worshippers, defeated their enemies, or strengthened their domains, gain **1 Depth** with them. When you **Cast a Spell**, you may spend **1 Depth** to make the result one step better: a failure becomes a success with Threat left over, or a success with Threat left over becomes a clean success.",
      "Thaumaturgy": "Ask your deity for a wonder in their domains. The Oracle names a number from 1 to 5 (or says no). Split it between Conditions taken and Depth spent, and the wonder happens.\n\n- 1: Feed a crowd.\n- 2: Calm a storm.\n- 3: Foresee an Ominous Force.\n- 4: Summon a divine envoy.\n- 5: Destroy or reshape a land."
    }
  },
  struggles: {
    "Amnesia": {
      "Shards": "Once per Session, when you would take your 4th Condition (which would make you **Reach Your Limit**), you can mark 1 Memory instead of that Condition. A memory floods back in the middle of the crisis: describe a flashback that shows how you survived something like this before, then act on it.\n\n- **Clear all your Conditions**, as you would when you Reach Your Limit, but you don't act out an outburst or gain a Flaw.\n- Mark 1 Experience.\n- **The price:** the Oracle brings someone or something from your old life into the Scene, like a face that knows you, an old debt, or an enemy's mark."
    },
    "Betrayed": {
      "Driven": "You can take 1 Wound to ignore all Setback dice from Conditions on your next roll.",
      "Wary": "When you gain Depth with another #Being, take 1 Condition."
    },
    "Caretaker": {
      "Watchful Eye": "When you worry about your dependent, you may take 1 Condition to ask the Oracle a question about their location, activities, or wellbeing, and they will answer truthfully. When you End the Session, if you feel your dependent mostly did what you wanted, mark 1 Experience.",
      "Troublesome": "When you hurt or fail to protect your dependent (Oracle's call), take 1 Condition."
    },
    "Coward": {
      "Flinch": "When real danger first threatens you in a Scene, mark Frightened (the box on this Struggle). While Frightened, add 1 {setback} die to your first attack each Scene.",
      "Skittish": "While Frightened, add 1 {boost} die to rolls made to flee or hide from danger, and you mark 1 Experience when you make such a roll.",
      "Terrified": "When you mark Frightened, and when you take a Condition while already Frightened (other than from this Move), take an additional Condition."
    },
    "Dark Whisperer": {
      "Shoulder Devil": "Your Dark Whisperer is a #Nonplayer that no one else can perceive and that you can’t Sense Motive against. When you ask your Dark Whisperer a question, they will usually tell you the truth or what they want you to do next. If you accept their words, add 1 {boost} die to your next roll, but mark a Whisper. While all 5 Whispers are marked, you can't accept their words for the {boost} die until you try to reject them.",
      "Shadow Puppet": "When you try to reject your Dark Whisperer’s words, roll Willpower against 1 {difficulty} die for each Whisper, then erase your Whispers.\n\n@success You shut them down; mark 1 Experience.\n@threat Their words echo in your mind; take 2 Conditions.\n@failure You obey them, perhaps without realizing it; mark 1 Experience, and the Oracle makes a Move."
    },
    "Disillusioned": {
      "Cynic": "You can always ask one extra question when you Sense Motive, even on a failure. You also add 1 {boost} die to Face the Odds when you try to overcome deceptions of any kind.",
      "Pessimist": "You can't make **Aid Another** for a plan you think will fail (say so out loud) unless you first take 1 Condition. When you Comfort or Support someone, they get one less option."
    },
    "Doomed": {
      "Bad Days": "If the answer to the question above is “No”, mark 1 Doom and take 1 Condition.\nDoom starts at 0 and represents your affliction’s progress. At 5 Doom, it's too late for a cure; your affliction will claim you next session.",
      "Not Like This": "When you would make *Face Death*, you may instead Invoke Your Doom: say how your affliction (or how others view it) helps you survive, then mark 1 Doom, clear 1 Wound, and keep acting. You don't gain a Flaw, since you know it wasn’t your time, yet."
    },
    "Cursed": {
      "Turn It Loose": "Once per Scene, when your curse would cause you trouble, you may take 1 Condition to turn it on a #Being, #Object, or place within #Room instead. Say what it looks like; the Oracle says what it does to them.",
      "Acting Up": "When your curse acts up at a bad moment (Oracle's call, once per Session, or as part of a Move), take 1 Condition. The Oracle describes the trouble it causes."
    },
    "Emotionally Scarred": {
      "Don't Provoke Me": "Add 1 {boost} die to rolls intended to directly prevent or de-escalate violence.",
      "Instincts": "Once per scene, when you get hurt or witness unexpected violence, choose one instinct below. Until the violence is over or the scene ends, when you act in a way that doesn't follow this instinct, take 1 Condition.\n\n- Fight: charge, attack, throw, destroy\n- Flee: hide, escape, run, fortify\n- Freeze: stop, stare, follow orders, hold tightly"
    },
    "Folk Hero": {
      "Inspiring Presence": "Anybody who isn’t a noble or someone with power will treat you as family, offering you shelter and whatever resources they have. When you Protect Another to defend ordinary people, you can also have another #Player clear a Condition.",
      "Weight of Duty": "When you refuse a chance to help the common folk, take 1 Condition."
    },
    "Forbidden Romance": {
      "Soft Spot": "When you get news that your beloved is in danger, take 1 Condition, plus another one if you don’t immediately drop everything to go and try saving them."
    },
    "Hunted": {
      "Catch Me If You Can": "When you would take 1 Condition, you may instead mark Heat. How do you leave evidence of your presence behind? When you Enjoy Downtime, you may pay 100 Coins to erase your Heat.",
      "Reckoning": "When you reach 3 Heat, or Make Camp with 1 or more Heat, roll Subterfuge against 1 {difficulty} die for each Heat, then erase your Heat.\n\n@success Hunters get distressingly close to finding you, but you slip away; mark 1 Experience.\n@threat Hunters arrive, but you have a chance to act before they spot you.\n@failure Hunters arrive in force here and now."
    },
    "Indebted": {
      "Collectors": "After you Enjoy Downtime, agents of your creditor approach; roll Influence against 1 {difficulty} die for each Debt.\n\n@success They only want to remind you of your dues; mark 1 Experience.\n@threat They want a small favor or item; take 1 Condition if you refuse them.\n@failure They want something big, and are prepared to force your hand."
    },
    "Innocent": {
      "Impressionable": "Once per scene, when you reject the words of a #Player or #Nonplayer, take 1 Condition."
    },
    "Lost Heritage": {
      "Seeker": "When you Unearth Secrets or Sneak Past in pursuit of something or someone related to your people, add 1 {boost} die. Once per session, when you find and study a relic of your people, tell the group what you learned and mark 1 Experience.",
      "Open Wound": "When you encounter an incomplete, lost part of your people’s culture, or a stolen relic, take 1 Condition."
    },
    "Ominous Dreams": {
      "Saw It Coming": "When you finish Making Camp successfully, gain Wyrd equal to your Willpower (min 1). When something terrible happens to another #Player (your call), you may spend 1 or 2 Wyrd to allow their #Player to re-roll that number of dice after making a roll and seeing the consequences. The new result is what really happens.",
      "No Rest for the All-Seeing": "When you finish Making Camp successfully, you clear 1 fewer Wound than you normally would."
    },
    "Pariah": {
      "Monster!": "When you first reveal your reviled aspect to a #Nonplayer, they’re surprised for a moment and they’re now afraid of you (note who). Add 1 {boost} die to Face the Odds, Pull Strings, or attacks against any #Nonplayer who’s afraid of you.",
      "Wretch": "Add 1 {setback} die to Face the Odds, Pull Strings, or attacks against any #Nonplayer who isn’t afraid of you."
    },
    "Reformed": {
      "Haunted": "You start with 2 Guilt; mark it now. When you act selfishly, you may mark Guilt to add 1 {boost} die to a roll. Whenever you have fewer Conditions than your Guilt (including when you first gain this Struggle), immediately take Conditions that fit until they match.",
      "Reparation": "Once per session, when you significantly help a #Nonplayer (Oracle's call), clear 1 Guilt and a Condition.",
      "Retribution": "When you attack someone from your villainous past, deal +1 ᴅᴍɢ to them while you have any Guilt."
    },
    "Renowned": {
      "Rumors & Legends": "Your Fame starts at 1. At the start of each session, tell the group a story that someone in the world (any #Nonplayer) heard about you. If your Fame is 2 or more, the Oracle may then add a twist or complication someone else heard. When you End the Session, if you lived up to the story (Oracle's final say), gain 1 Fame (max 3). Otherwise, lose 1 Fame (min -1) and take 1 Condition.",
      "Larger Than Life": "When you interact with the public, or try to live up to this session's story, you can roll your Fame in place of an approach (at Fame 0 or less, roll 1 {ability} die and add 1 {setback} die). If you do and don't get a clean success, you also lose 1 Fame."
    },
    "Secret Identity": {
      "Unmasked": "When your real identity is revealed to someone new, the Oracle may have the wrong people get news of you or move a danger a step closer (Oracle’s call)."
    },
    "Vengeful": {
      "Unwavering": "When you attack your archenemy (or anyone associated with them), add 1 {boost} die. Once per session, while pursuing your archenemy, when you would make *Face Death*, you instead keep acting with 3 Wounds marked.",
      "Consumed": "When you would take a course of action that pulls you away from vengeance against your archenemy, take 1 Condition."
    }
  },
  strugRewards: {
    "Achieve a Breakthrough.": "Achieve a Breakthrough. UNFINISHED: this filled a Path's Practice and Advances, which the new rules don't have. It needs a new effect before play."
  },
  struggleRules: {
    reveal: "**Reveal Your Struggle.** When you Make Camp while you carry an Injury, or when you Level Up, you may confess a new, terrible truth about your #Player's Struggle. If you do, reveal a new Struggle or add a new detail to an already revealed one. If you made it at camp, clear 1 Wound and its Injury."
  }
};
