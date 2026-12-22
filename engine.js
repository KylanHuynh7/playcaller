/* Winter Bowl play selector: rules, tables, plays, scoring and drawing.
   Shared by the page (window.Engine) and the tests (require). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Engine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---- Game rules: edit here if the rules change ----
  const CONFIG = {
    players: 5,
    downs: 4,
    firstDownYards: 20,
    mississippi: 5,          // seconds the QB has to throw
    qbRuns: false,
    spyBlitz: 'once per four sets of downs',
    field: { xMin: -15, xMax: 15, yMin: -2, yMax: 26 },
    goalBackLine: 10,        // back of the end zone on goal line plays
    endZoneDepth: 10,        // goal line to back line, in yards (not confirmed yet)
    redZoneGoalLine: 10,     // red zone drawings assume the goal line is this far past the line of scrimmage
    roles: ['X', 'S', 'Z', 'T'],
    qb: 'Alfonso',
    names: { X: 'Kylan', S: 'Justin', Z: 'Brian', T: 'Jaydon', A: 'Alfonso' },
    // Two playbooks. With the all-time QB, Alfonso lines up as a fifth receiver (role A),
    // the defense plays 5 in man with no spy, and the leftover rotating defender guards Alfonso.
    books: {
      alfonso: { label: 'Alfonso QB', qb: 'Alfonso', roles: ['X', 'S', 'Z', 'T'], spy: true, defaultMatchups: { onKylan: 'Danny', onBrian: 'Victor' } },
      lucas: { label: 'Lucas QB', qb: 'Lucas', roles: ['X', 'S', 'Z', 'T', 'A'], spy: false, qbAt: [0, -7], defaultMatchups: { onKylan: 'Jason', onBrian: 'Victor' } }, // leftover (Danny) on Alfonso
    },
    starts: { QB: [0, -5], X: [-12, 0], S: [6, -1], Z: [12, 0], T: [-2, -1] }, // base formation
    // Where receivers line up. A play picks one with "formation"; no field means base.
    // Labels say "left"/"right" so Flip swaps them.
    formations: {
      base: { label: 'Base', starts: { X: [-12, 0], S: [6, -1], Z: [12, 0], T: [-2, -1], A: [2.5, -1] } },
      trips: { label: 'Trips right', starts: { X: [-12, 0], T: [3, -1], S: [8, -2.5], Z: [12, 0], A: [-3, -1] } },
      stack: { label: 'Stack left', starts: { Z: [-13.5, -2.5], X: [-8.5, 0], T: [-2, -1], S: [8, -1], A: [3, -1] } },
      twins: { label: 'Twins left', starts: { X: [-12, 0], S: [-5.5, -1], T: [2, -1], Z: [12, 0], A: [-2, -1] } },
    },
    locked: { Justin: 'Joe', Jaydon: 'Ryan' },
    movers: ['Danny', 'Victor', 'Jason'],
    defaultMatchups: { onKylan: 'Danny', onBrian: 'Victor' }, // leftover is the spy
    game: { pointsPerTouchdown: 7, extraPoints: false, winScore: 35, fieldLength: null }, // fieldLength in yards, not decided yet
    recentWindow: 6,         // a called play is marked down for this many calls
    recentPenalty: 3,
    workedBonus: 0.5,        // per time a play worked this game (up to 2 times)
    missedPenalty: 1,        // once a play has failed twice more than it worked
    situations: [
      { id: 'first', label: 'First down', sub: '' },
      { id: 'short', label: 'Short', sub: '1-5 yds' },
      { id: 'medium', label: 'Medium', sub: '6-12 yds' },
      { id: 'long', label: 'Long', sub: '13+ yds' },
      { id: 'redzone', label: 'Red zone', sub: '6-15 out' },
      { id: 'goal', label: 'Goal line', sub: 'inside 5' },
    ],
    doubling: ['nobody', 'Brian', 'Kylan', 'both'],
  };

  // ---- Estimates, easy to edit. Order: quick, cross, curl, double, deep ----
  const TYPES = ['quick', 'cross', 'curl', 'double', 'deep'];
  const FIT = { Kylan: [1, 1, 2, 1, 1], Brian: [2, 2, 1, 1, 2], Justin: [2, 0, 1, 0, -1], Jaydon: [1, 0, 2, 0, -1], Alfonso: [1, 0, 2, 0, -1] };
  const EDGE = { Danny: [1, 2, 1, 1, 2], Victor: [0, 1, 0, -1, -1], Joe: [2, 1, 0, 1, 1], Ryan: [1, 1, 1, 2, -1], Jason: [0, -1, 0, 0, -1] };
  const THROW_BONUS = { easy: 0.5, medium: 0, hard: -1 };

  // ---- Playbook ----
  const PLAYS = [
    {"id":"dig","name":"Kylan Dig","situations":["first","medium","redzone"],"throw":"medium","reads":[{"role":"X","type":"cross"},{"role":"T","type":"curl"},{"role":"S","type":"quick"}],"hot":"T","tip":"{spy} stays short. Throw over him to Kylan.","routes":{"X":[[-12,12],[3,12]],"S":[[6,5],[12,5]],"Z":[[12,14],[13.5,11]],"T":[[-4,5]]},"fakeBlock":1,"jobs":{"X":"Run 12 yards, cut inside, cross behind {spy}.","S":"Run 5 yards, break to the sideline.","Z":"Run 14 yards hard, stop, come back to the sideline.","T":"Fake block, then turn around at 5 yards."},"core":true,"nearSpy":false},
    {"id":"comeback","name":"Kylan Comeback","situations":["short","medium"],"throw":"medium","reads":[{"role":"X","type":"curl"},{"role":"T","type":"quick"},{"role":"S","type":"curl"}],"hot":"T","tip":"Throw to the sideline. Only Kylan can reach it.","routes":{"X":[[-12,11],[-13.5,8]],"S":[[7,6]],"Z":[[12,10],[4,21]],"T":[[-5,0.5],[-10,2.5]]},"fakeBlock":1,"jobs":{"X":"Run 11 yards hard, stop, come back to the sideline.","S":"Run 6 yards, turn around.","Z":"Run 10 yards, then angle deep to the middle.","T":"Fake block, then run to the left flat."},"core":false,"nearSpy":false},
    {"id":"outup","name":"Kylan Out and Up","situations":["first","long"],"throw":"easy","reads":[{"role":"X","type":"double"},{"role":"Z","type":"cross"},{"role":"T","type":"curl"}],"hot":"T","tip":"Pump the out, then throw far. Long is better than short.","routes":{"X":[[-12,6],[-14,7],[-14,24]],"S":[[6,5],[12,5]],"Z":[[12,11],[-2,14]],"T":[[-4,5]]},"fakeBlock":1,"jobs":{"X":"Run 6 yards, fake the out, then sprint deep.","S":"Run 5 yards, break to the sideline.","Z":"Run 11 yards, cross the middle behind {spy}.","T":"Fake block, then turn around at 5 yards."},"core":true,"nearSpy":false},
    {"id":"go","name":"Kylan Go","situations":["long"],"throw":"easy","reads":[{"role":"X","type":"deep"},{"role":"Z","type":"cross"},{"role":"T","type":"curl"}],"hot":"T","tip":"Kylan is alone on the left. Air it out.","routes":{"X":[[-12,25]],"S":[[7,7]],"Z":[[12,14],[2,16]],"T":[[-4,5]]},"fakeBlock":1,"jobs":{"X":"Sprint straight down the sideline.","S":"Run 7 yards, turn around.","Z":"Run 14 yards, cut inside, pull defenders your way.","T":"Fake block, then turn around at 5 yards."},"core":false,"nearSpy":false},
    {"id":"xpost","name":"Kylan Post","situations":["first","long"],"throw":"easy","reads":[{"role":"X","type":"deep"},{"role":"Z","type":"curl"},{"role":"T","type":"curl"}],"hot":"T","tip":"Throw it far to the middle as Kylan runs past {onKylan}.","routes":{"X":[[-12,10],[-2,25]],"S":[[7,6]],"Z":[[12,11],[13.5,8]],"T":[[-5,5]]},"fakeBlock":1,"jobs":{"X":"Run 10 yards, then angle deep to the middle.","S":"Run 6 yards, turn around.","Z":"Run 11 yards hard, stop, come back to the sideline.","T":"Fake block, then turn around at 5 yards."},"core":false,"nearSpy":false},
    {"id":"slants","name":"Kylan Slant","situations":["short","goal"],"throw":"medium","reads":[{"role":"X","type":"quick"},{"role":"T","type":"quick"},{"role":"Z","type":"quick"}],"hot":"T","tip":"{onKylan} inside? Throw Jaydon in the flat.","routes":{"X":[[-12,3],[-6,8]],"S":[[9,2],[14,3]],"Z":[[12,4],[5,9]],"T":[[-5,0.5],[-10,2]]},"fakeBlock":1,"jobs":{"X":"Run 3 yards, cut inside fast.","S":"Run to the right flat.","Z":"Run 4 yards, cut inside.","T":"Fake block, then run to the left flat."},"core":false,"nearSpy":false},
    {"id":"whip","name":"Kylan Whip","situations":["short","goal"],"throw":"medium","reads":[{"role":"X","type":"double"},{"role":"Z","type":"cross"},{"role":"S","type":"quick"}],"hot":"S","tip":"Fake the slant, break back out. Throw to the sideline.","routes":{"X":[[-12,3],[-9,5],[-14,5]],"S":[[8.5,1],[10,2]],"Z":[[12,9],[-3,9]],"T":[[-3,5]]},"fakeBlock":1,"jobs":{"X":"Fake the slant, then break back to the sideline.","S":"Run to the right flat.","Z":"Run 9 yards, cross the middle.","T":"Fake block, then turn around at 5 yards."},"core":false,"nearSpy":false},
    {"id":"mesh","name":"Brian Crosser","situations":["short","medium"],"throw":"medium","reads":[{"role":"Z","type":"cross"},{"role":"X","type":"cross"},{"role":"T","type":"curl"}],"hot":"Z","tip":"Lead Brian left, past {spy}. He and Kylan pass with no contact.","routes":{"X":[[-8,9],[9,9]],"S":[[6,10],[12,17]],"Z":[[9,2],[-10,3]],"T":[[-3,6]]},"fakeBlock":1,"jobs":{"X":"Cross the field at 9 yards, behind Brian.","S":"Run 10 yards, then angle to the corner.","Z":"Cross the field at 3 yards. Keep running.","T":"Fake block, then turn around at 6 yards."},"core":false,"nearSpy":true},
    {"id":"deepcross","name":"Brian Deep Cross","situations":["first","long","redzone"],"throw":"medium","reads":[{"role":"Z","type":"cross"},{"role":"X","type":"deep"},{"role":"T","type":"curl"}],"hot":"T","tip":"Throw it ahead of Brian, away from {onBrian}.","routes":{"X":[[-12,25]],"S":[[6,4],[12,4]],"Z":[[12,8],[-8,17]],"T":[[-4,5]]},"fakeBlock":1,"jobs":{"X":"Sprint deep. Clear out the left side.","S":"Run 4 yards, break to the sideline.","Z":"Run 8 yards, then cross deep to the left.","T":"Fake block, then turn around at 5 yards."},"core":true,"nearSpy":false},
    {"id":"bdig","name":"Brian Dig","situations":["first","medium"],"throw":"medium","reads":[{"role":"Z","type":"cross"},{"role":"S","type":"quick"},{"role":"T","type":"quick"}],"hot":"T","tip":"Wait for Brian to clear {spy}, then throw over the middle.","routes":{"X":[[-12,24]],"S":[[6,5],[13,5]],"Z":[[12,11],[-3,11]],"T":[[-5,0.5],[-10,2.5]]},"fakeBlock":1,"jobs":{"X":"Sprint deep. Take {onKylan} with you.","S":"Run 5 yards, break to the sideline.","Z":"Run 11 yards, cut inside, cross behind {spy}.","T":"Fake block, then run to the left flat."},"core":true,"nearSpy":false},
    {"id":"post","name":"Brian Post","situations":["first","long"],"throw":"easy","reads":[{"role":"Z","type":"deep"},{"role":"X","type":"curl"},{"role":"T","type":"curl"}],"hot":"T","tip":"Throw it far to the middle as Brian runs past {onBrian}.","routes":{"X":[[-12,11],[-13.5,8]],"S":[[6,5],[13,5]],"Z":[[12,10],[2,25]],"T":[[-4,5]]},"fakeBlock":1,"jobs":{"X":"Run 11 yards hard, stop, come back to the sideline.","S":"Run 5 yards, break to the sideline.","Z":"Run 10 yards, then angle deep to the middle.","T":"Fake block, then turn around at 5 yards."},"core":false,"nearSpy":false},
    {"id":"stopgo","name":"Brian Stop and Go","situations":["first","long"],"throw":"easy","reads":[{"role":"Z","type":"double"},{"role":"X","type":"cross"},{"role":"T","type":"curl"}],"hot":"T","tip":"Pump when Brian stops, then throw deep down the sideline.","routes":{"X":[[-12,12],[2,12]],"S":[[5,6]],"Z":[[12,6],[11,5],[13.5,8],[13.5,25]],"T":[[-5,5]]},"fakeBlock":1,"jobs":{"X":"Run 12 yards, cut inside.","S":"Run 6 yards, turn around.","Z":"Run 6 yards, stop, then sprint deep outside.","T":"Fake block, then turn around at 5 yards."},"core":false,"nearSpy":false},
    {"id":"bslant","name":"Brian Slant","situations":["short","goal"],"throw":"medium","reads":[{"role":"Z","type":"quick"},{"role":"S","type":"quick"},{"role":"X","type":"quick"}],"hot":"S","tip":"{onBrian} inside? Throw Justin in the flat.","routes":{"X":[[-12,4],[-14,9]],"S":[[9,1],[14,2]],"Z":[[12,3],[5,8]],"T":[[-5,0.5],[-10,2]]},"fakeBlock":1,"jobs":{"X":"Run to the back corner.","S":"Run to the right flat.","Z":"Run 3 yards, cut inside fast.","T":"Fake block, then run to the left flat."},"core":false,"nearSpy":false},
    {"id":"backline","name":"Brian Back Line","situations":["goal"],"throw":"medium","reads":[{"role":"Z","type":"cross"},{"role":"T","type":"quick"},{"role":"S","type":"quick"}],"hot":"T","tip":"Brian runs along the back line. Throw it in front of him.","routes":{"X":[[-12,5],[-14,5]],"S":[[8.5,1],[10,2]],"Z":[[12,9],[-8,9]],"T":[[-5,0.5],[-9,2]]},"fakeBlock":1,"jobs":{"X":"Run 5 yards, break to the sideline.","S":"Run to the right flat.","Z":"Run 9 yards, cut inside along the back line.","T":"Fake block, then run to the left flat."},"core":false,"nearSpy":false},
    {"id":"quickout","name":"Justin Quick Out","situations":["short","goal"],"throw":"easy","reads":[{"role":"S","type":"quick"},{"role":"T","type":"curl"},{"role":"X","type":"quick"}],"hot":"S","tip":"{onJustin} looks closer than he is. Throw low and outside.","routes":{"X":[[-12,3],[-6,9]],"S":[[6,5],[12,5]],"Z":[[12,22]],"T":[[-3,5]]},"fakeBlock":1,"jobs":{"X":"Run 3 yards, cut inside.","S":"Run 5 yards, break to the sideline. Ball comes fast.","Z":"Sprint deep. Take {onBrian} with you.","T":"Fake block, then turn around at 5 yards."},"core":true,"nearSpy":false},
    {"id":"flood","name":"Justin Flood","situations":["first","medium","long","redzone"],"throw":"medium","reads":[{"role":"S","type":"cross"},{"role":"T","type":"quick"},{"role":"Z","type":"deep"}],"hot":"T","tip":"Look right only. Throw to whoever gets open.","routes":{"X":[[-12,7],[-2,15]],"S":[[6,10],[13,10]],"Z":[[12,24]],"T":[[3,0.5],[9,2]]},"fakeBlock":1,"jobs":{"X":"Run 7 yards, then angle to the middle.","S":"Run 10 yards, break to the sideline.","Z":"Sprint deep. Take {onBrian} with you.","T":"Fake block, then cross to the right flat."},"core":true,"nearSpy":false},
    {"id":"sit","name":"Justin Sit","situations":["first","medium","long"],"throw":"easy","reads":[{"role":"S","type":"curl"},{"role":"Z","type":"cross"},{"role":"T","type":"quick"}],"hot":"T","tip":"Justin stops and turns. Hit him in the chest.","routes":{"X":[[-12,24]],"S":[[7,9],[8,8]],"Z":[[12,14],[-4,17]],"T":[[-5,0.5],[-10,2.5]]},"fakeBlock":1,"jobs":{"X":"Sprint deep. Take {onKylan} with you.","S":"Run 9 yards, stop, turn around.","Z":"Run 14 yards, then cross deep to the left.","T":"Fake block, then run to the left flat."},"core":false,"nearSpy":false},
    {"id":"jwhip","name":"Justin Whip","situations":["short","goal"],"throw":"medium","reads":[{"role":"S","type":"double"},{"role":"Z","type":"cross"},{"role":"T","type":"quick"}],"hot":"T","tip":"Justin fakes inside, then breaks out. Lead him to the sideline.","routes":{"X":[[-12,4],[-14,9]],"S":[[6,3],[5,4.5],[13,5]],"Z":[[12,9],[-4,9]],"T":[[-5,0.5],[-10,2]]},"fakeBlock":1,"jobs":{"X":"Run to the back corner.","S":"Fake inside, then break to the sideline.","Z":"Run 9 yards, cut inside along the back line.","T":"Fake block, then run to the left flat."},"core":false,"nearSpy":false},
    {"id":"leak","name":"Jaydon Leak","situations":["first","short","medium","redzone"],"throw":"easy","reads":[{"role":"T","type":"double"},{"role":"S","type":"quick"},{"role":"X","type":"deep"}],"hot":"S","tip":"Jaydon sells the block, then leaks left. Fire it in hard.","routes":{"X":[[-12,24]],"S":[[6,5],[13,5]],"Z":[[12,12],[1,12]],"T":[[-5,1],[-9,4]]},"fakeBlock":2,"jobs":{"X":"Sprint deep. Take {onKylan} with you.","S":"Run 5 yards, break to the sideline.","Z":"Run 12 yards, cut inside.","T":"Hold the block for 2 seconds, then leak left."},"core":true,"nearSpy":false},
    {"id":"pop","name":"Jaydon Pop","situations":["short","goal"],"throw":"easy","reads":[{"role":"T","type":"curl"},{"role":"S","type":"quick"},{"role":"X","type":"quick"}],"hot":"T","tip":"Best when you expect a blitz. Jaydon sits where {spy} was.","routes":{"X":[[-12,4],[-14,9]],"S":[[6,5],[12,5]],"Z":[[12,22]],"T":[[-3,5]]},"fakeBlock":1,"jobs":{"X":"Run to the back corner.","S":"Run 5 yards, break to the sideline.","Z":"Sprint deep. Take {onBrian} with you.","T":"Fake block, then turn around at 5 yards."},"core":true,"nearSpy":true},
    {"id":"drag","name":"Jaydon Drag","situations":["medium"],"throw":"medium","reads":[{"role":"T","type":"quick"},{"role":"Z","type":"deep"},{"role":"S","type":"deep"}],"hot":"T","tip":"Jaydon runs away from {onJaydon}. Lead him to the right.","routes":{"X":[[-12,12],[-2,14]],"S":[[6,20]],"Z":[[12,24]],"T":[[3,1],[11,3]]},"fakeBlock":1,"jobs":{"X":"Run 12 yards, cut inside. Clear out.","S":"Sprint straight up the field. Clear out.","Z":"Sprint deep. Take {onBrian} with you.","T":"Fake block, then run right, short and flat."},"core":false,"nearSpy":true},
    {"id":"hook","name":"Jaydon Hook","situations":["long"],"throw":"medium","reads":[{"role":"T","type":"curl"},{"role":"S","type":"cross"},{"role":"Z","type":"deep"}],"hot":"T","tip":"Hit Jaydon as he turns from {onJaydon}. Let him run.","routes":{"X":[[-12,24]],"S":[[6,10],[13,10]],"Z":[[12,12],[2,24]],"T":[[-6,1],[-6,6]]},"fakeBlock":1,"jobs":{"X":"Sprint deep. Take {onKylan} with you.","S":"Run 10 yards, break to the sideline.","Z":"Run 12 yards, then angle deep to the middle.","T":"Fake block, slide left, turn around at 6 yards."},"core":false,"nearSpy":false},
    // Added for the first-to-35 game; each passed play-reviewer and play-coach review.
    {"id":"tquick","name":"Justin Trips Quick Out","formation":"trips","situations":["short","goal"],"throw":"easy","reads":[{"role":"S","type":"quick"},{"role":"Z","type":"quick"},{"role":"T","type":"curl"}],"hot":"S","tip":"Justin's out comes open fast. Throw it early to the sideline.","routes":{"X":[[-12,6],[-14.5,6]],"S":[[8,3],[12.5,3.5]],"Z":[[12,4],[6,9]],"T":[[5,5]]},"fakeBlock":1,"jobs":{"X":"Run 6 yards, break to the sideline.","S":"Run 3 yards, break to the sideline. Ball comes fast.","Z":"Run 4 yards, cut inside.","T":"Fake block, run 5 yards, sit in the open space away from {spy}."},"core":false,"nearSpy":false},
    {"id":"tpost","name":"Brian Trips Post","formation":"trips","situations":["long"],"throw":"medium","reads":[{"role":"Z","type":"deep"},{"role":"T","type":"quick"},{"role":"S","type":"deep"}],"hot":"T","tip":"Launch it to Brian in the middle. If he's covered, Jaydon in the flat.","routes":{"X":[[-12,12],[-10.5,9.5]],"S":[[8,12],[13,20]],"Z":[[12,10],[3,24]],"T":[[9.5,3]]},"fakeBlock":1,"jobs":{"X":"Run 12 yards, stop, turn around.","S":"Run 12 yards, then angle to the corner.","Z":"Run 10 yards, then angle deep to the middle.","T":"Fake block, then run to the right flat."},"core":false,"nearSpy":false},
    {"id":"sfade","name":"Brian Stack Fade","formation":"stack","situations":["first","long","redzone"],"throw":"medium","reads":[{"role":"Z","type":"deep"},{"role":"T","type":"quick"},{"role":"X","type":"quick"}],"hot":"X","tip":"Brian gets a free run behind Kylan. Throw it deep, a few yards off the sideline.","routes":{"X":[[-8.5,4],[-3,9]],"S":[[8,6],[6.8,4.3]],"Z":[[-13.5,4],[-11,22]],"T":[[-7,1],[-11.5,2.5]]},"fakeBlock":1,"jobs":{"X":"Run 4 yards, cut inside fast.","S":"Run 6 yards, turn around.","Z":"Line up behind and outside Kylan. Sprint deep, a few yards off the sideline.","T":"Fake block, then run to the left flat."},"core":false,"nearSpy":false},
    {"id":"scorner","name":"Kylan Stack Corner","formation":"stack","situations":["first","long","redzone"],"throw":"medium","reads":[{"role":"X","type":"deep"},{"role":"Z","type":"quick"},{"role":"T","type":"curl"}],"hot":"Z","tip":"Throw Kylan the corner, high and to the sideline. Blitz or tight? Brian in the flat at once.","routes":{"X":[[-9,9],[-14,17]],"S":[[8,10],[13,10]],"Z":[[-13,1.5],[-14.5,2]],"T":[[-3,5]]},"fakeBlock":1,"jobs":{"X":"Run 9 yards, then angle to the corner.","S":"Run 10 yards, break to the sideline.","Z":"Line up behind and outside Kylan. Run 3 yards to the sideline.","T":"Fake block, then turn around at 5 yards."},"core":false,"nearSpy":false},
    {"id":"wswing","name":"Jaydon Twins Swing","formation":"twins","situations":["short","medium"],"throw":"easy","reads":[{"role":"T","type":"quick"},{"role":"Z","type":"deep"},{"role":"S","type":"curl"}],"hot":"T","tip":"Throw Jaydon the ball early, out in front of him. If {onBrian} jumps it, launch it to Brian.","routes":{"X":[[-12,22]],"S":[[-5.5,8],[-6,7]],"Z":[[12,24]],"T":[[6,0],[11,3]]},"fakeBlock":1,"jobs":{"X":"Sprint deep. Take {onKylan} with you.","S":"Run 8 yards, stop, turn around.","Z":"Sprint deep down the sideline.","T":"Fake block, then swing out to the right flat."},"core":false,"nearSpy":false},
    {"id":"jcorner","name":"Justin Corner","situations":["goal"],"throw":"medium","reads":[{"role":"S","type":"deep"},{"role":"Z","type":"curl"},{"role":"T","type":"quick"}],"hot":"T","tip":"Throw Justin high and outside, toward the back corner.","routes":{"X":[[-12,4],[-6,8]],"S":[[6,6],[13,10]],"Z":[[12,4],[12.5,3]],"T":[[-5,0.5],[-10,2]]},"fakeBlock":1,"jobs":{"X":"Run 4 yards, cut inside.","S":"Run 6 yards, then angle to the corner.","Z":"Run 4 yards, stop, turn back to the sideline.","T":"Fake block, then run to the left flat."},"core":false,"nearSpy":false},
    {"id":"khitch","name":"Kylan Hitch","situations":["first","short","medium"],"throw":"easy","reads":[{"role":"X","type":"curl"},{"role":"T","type":"quick"},{"role":"S","type":"quick"}],"hot":"T","tip":"Throw at Kylan's outside shoulder.","routes":{"X":[[-12,7],[-13.5,4.5]],"S":[[6,5],[10.5,5]],"Z":[[12,12],[11.5,11]],"T":[[-5,0.5],[-7.5,2]]},"fakeBlock":1,"jobs":{"X":"Run 7 yards, stop, turn back to the sideline.","S":"Run 5 yards, break to the sideline.","Z":"Run 12 yards, stop, turn around.","T":"Fake block, then run to the left flat."},"core":false,"nearSpy":false},
    {"id":"kfade","name":"Kylan Fade","situations":["goal"],"throw":"medium","reads":[{"role":"X","type":"deep"},{"role":"T","type":"quick"},{"role":"S","type":"quick"}],"hot":"T","tip":"Throw it high and outside. Only Kylan can get it.","routes":{"X":[[-12.5,4],[-13.5,10]],"S":[[8.5,1],[10,2]],"Z":[[12,3],[6,7]],"T":[[-6,0.5],[-10,2]]},"fakeBlock":1,"jobs":{"X":"Run to the back corner.","S":"Run to the right flat.","Z":"Run 3 yards, cut inside.","T":"Fake block, then run to the left flat."},"core":false,"nearSpy":false},
    {"id":"tgo","name":"Kylan Trips Go","formation":"trips","situations":["first","redzone"],"throw":"medium","reads":[{"role":"X","type":"deep"},{"role":"Z","type":"cross"},{"role":"T","type":"quick"}],"hot":"T","tip":"Kylan is alone on the left. Throw it high where only he can get it.","routes":{"X":[[-11.5,8],[-12,22]],"S":[[8,6],[7,4.3]],"Z":[[12,12],[0,13]],"T":[[9.5,3]]},"fakeBlock":1,"jobs":{"X":"Sprint deep, a few yards off the sideline.","S":"Run 6 yards, turn around.","Z":"Run 12 yards, cut inside behind {spy}.","T":"Fake block, then run to the right flat."},"core":false,"nearSpy":false},
    // Red zone plays (6-15 out); each passed play-reviewer and play-coach review.
    {"id":"rslantgo","name":"Brian Slant and Go","situations":["redzone"],"throw":"medium","reads":[{"role":"Z","type":"double"},{"role":"S","type":"quick"},{"role":"T","type":"quick"}],"hot":"S","tip":"Pump when Brian fakes inside, then throw to the back corner and let him run under it.","routes":{"X":[[-12,3],[-6,8]],"S":[[6,2.5],[9.5,2.5]],"Z":[[12,3],[10,5],[13.5,19]],"T":[[-5,0.5],[-10,2]]},"fakeBlock":1,"jobs":{"X":"Run 3 yards, cut inside fast.","S":"Run 3 yards, break to the sideline under Brian.","Z":"Run 3 yards, fake the slant inside, then sprint to the back corner.","T":"Fake block, then run to the left flat."},"core":false,"nearSpy":false},
    {"id":"rseam","name":"Kylan Twins Seam","formation":"twins","situations":["redzone"],"throw":"medium","reads":[{"role":"X","type":"deep"},{"role":"S","type":"quick"},{"role":"T","type":"quick"}],"hot":"S","tip":"Throw it high over {spy} to Kylan. If {onKylan} is on top of him, Justin to the sideline.","routes":{"X":[[-9,3],[-7,7],[-7,17]],"S":[[-5.5,5.5],[-13,5.5]],"Z":[[12,11],[3,11]],"T":[[5,0.5],[9,2.5]]},"fakeBlock":1,"jobs":{"X":"Angle inside, then sprint straight up into the end zone.","S":"Run 5 yards, break to the left sideline behind Kylan.","Z":"Run 11 yards into the end zone, cut inside.","T":"Fake block, then run to the right flat."},"core":false,"nearSpy":false},
    {"id":"rtcorner","name":"Brian Trips Corner","formation":"trips","situations":["redzone"],"throw":"medium","reads":[{"role":"Z","type":"deep"},{"role":"T","type":"quick"},{"role":"S","type":"curl"}],"hot":"T","tip":"Throw the corner high and outside so Brian runs under it. If {onBrian} is on top of him, hit Jaydon in the flat.","routes":{"X":[[-12.5,17]],"S":[[8,5.5],[7,4.5]],"Z":[[10,7],[14,17]],"T":[[9.5,1.5]]},"fakeBlock":1,"jobs":{"X":"Sprint deep. Take {onKylan} with you.","S":"Run 5 yards, turn around.","Z":"Angle inside for 7 yards, then break to the corner.","T":"Fake block, then run to the right flat."},"core":false,"nearSpy":false},
    // Man-coverage plays from teammate feedback; each passed play-reviewer and play-coach review.
    {"id":"b_screen","name":"Brian Stack Screen","formation":"stack","situations":["first","short"],"throw":"easy","reads":[{"role":"Z","type":"quick"},{"role":"S","type":"quick"},{"role":"X","type":"deep"}],"hot":"Z","tip":"Throw to Brian at the snap. Kylan and Jaydon clear the way.","routes":{"X":[[-11,2.5],[-9,14]],"S":[[8,5],[13,5]],"Z":[[-14.5,-1],[-13.5,8]],"T":[[-5,0],[-7.5,3]]},"fakeBlock":1,"jobs":{"X":"Block the first defender who comes at Brian. No throw after 2 seconds? Sprint deep.","S":"Run 5 yards, break to the sideline.","Z":"Step back to the sideline, catch it, run up the field.","T":"Fake block, then run left and block {spy}."},"core":false,"nearSpy":false},
    {"id":"b_jet","name":"Brian Jet","situations":["first","medium"],"throw":"easy","reads":[{"role":"Z","type":"quick"},{"role":"X","type":"curl"},{"role":"S","type":"quick"}],"hot":"Z","tip":"Flip it to Brian crossing in front of you. Jaydon leads the way left.","routes":{"X":[[-12.5,12],[-13.5,9]],"S":[[6,5],[12,5]],"Z":[[6,0],[-2,0],[-6,1.5],[-7,9]],"T":[[-5,0.5],[-8,3.5]]},"fakeBlock":1,"jobs":{"X":"Run 12 yards hard, stop, come back to the sideline.","S":"Run 5 yards, break to the sideline.","Z":"Sprint left along the line, catch the flip, turn up behind Jaydon.","T":"Fake block, then lead left. Block {spy}."},"core":false,"nearSpy":false},
    {"id":"b_comeback","name":"Brian Twins Comeback","formation":"twins","situations":["medium","long"],"throw":"medium","reads":[{"role":"Z","type":"curl"},{"role":"T","type":"quick"},{"role":"X","type":"cross"}],"hot":"T","tip":"Throw to the sideline as Brian stops. If {onBrian} sits on it, Jaydon in the flat.","routes":{"X":[[-12,12],[-3,12]],"S":[[-5.5,5],[-13,4.5]],"Z":[[12,14],[13.5,11]],"T":[[6,0.5],[10,2.5]]},"fakeBlock":1,"jobs":{"X":"Run 12 yards, cut inside.","S":"Run 5 yards, break to the left sideline.","Z":"Run 14 yards hard, stop, come back to the sideline.","T":"Fake block, then run to the right flat."},"core":false,"nearSpy":false},
    {"id":"b_stackdig","name":"Brian Stack Dig","formation":"stack","situations":["first","medium","redzone","long"],"throw":"medium","reads":[{"role":"Z","type":"cross"},{"role":"X","type":"quick"},{"role":"T","type":"quick"}],"hot":"X","tip":"Brian cuts inside behind {spy}. Throw it in front of him. Shot: Justin deep.","routes":{"X":[[-8.5,3],[-4,7]],"S":[[8.5,20]],"Z":[[-13,11],[-1,12]],"T":[[-6,0],[-11,2]]},"fakeBlock":1,"jobs":{"X":"Run 3 yards, cut inside fast.","S":"Sprint straight up the field. Deep shot.","Z":"Line up behind Kylan. Run 11 yards, cut inside behind {spy}.","T":"Fake block, then run to the left flat."},"core":false,"nearSpy":false},
    {"id":"k_bshoulder","name":"Kylan Back Shoulder","situations":["medium","long","redzone"],"throw":"medium","reads":[{"role":"X","type":"deep"},{"role":"Z","type":"cross"},{"role":"T","type":"quick"}],"hot":"T","tip":"Throw before Kylan turns, low and outside to his back shoulder.","routes":{"X":[[-12.5,10],[-13,15],[-12.5,13.5]],"S":[[6,5],[12,5]],"Z":[[12,10],[1,10]],"T":[[-5,0.5],[-9,2.5]]},"fakeBlock":1,"jobs":{"X":"Sprint up the sideline. At 15 yards, turn back for the ball.","S":"Run 5 yards, break to the sideline.","Z":"Run 10 yards, cut inside, cross the middle.","T":"Fake block, then run to the left flat."},"core":false,"nearSpy":false},
    {"id":"k_switch","name":"Kylan Stack Switch","formation":"stack","situations":["first","medium"],"throw":"medium","reads":[{"role":"X","type":"curl"},{"role":"Z","type":"cross"},{"role":"T","type":"quick"}],"hot":"T","tip":"Kylan and Brian cross at the snap. Throw Kylan's comeback to the sideline, then Brian over the middle.","routes":{"X":[[-12,6],[-13,11],[-14,9]],"S":[[8.5,20]],"Z":[[-10,2],[2,10]],"T":[[4,0.5],[7.5,2]]},"fakeBlock":1,"jobs":{"X":"Release outside of Brian, run 11 yards, stop, come back to the sideline.","S":"Sprint straight up the field. Deep shot.","Z":"Release inside under Kylan, then angle across the middle at 10 yards.","T":"Fake block, then run to the right flat."},"core":false,"nearSpy":false},
    {"id":"s_option","name":"Justin Option","situations":["first","short","medium"],"throw":"medium","reads":[{"role":"S","type":"quick"},{"role":"Z","type":"cross"},{"role":"T","type":"quick"}],"hot":"T","tip":"Watch {onJustin}. Throw as Justin breaks away from him, low and outside.","routes":{"X":[[-12,7],[-13.5,4.5]],"S":[[6,6],[12,6]],"Z":[[12,12],[-2,12]],"T":[[-5,0.5],[-9,2.5]]},"fakeBlock":1,"jobs":{"X":"Run 7 yards, stop, turn back to the sideline.","S":"Run 6 yards. {onJustin} inside? Break out. {onJustin} outside? Stop, turn around.","Z":"Run 12 yards, cut inside, cross behind {spy}. Catch and keep running.","T":"Fake block, then run to the left flat."},"core":false,"nearSpy":false},
    {"id":"s_twinsrub","name":"Justin Twins Rub","formation":"twins","situations":["short","redzone"],"throw":"easy","reads":[{"role":"S","type":"quick"},{"role":"X","type":"cross"},{"role":"Z","type":"curl"}],"hot":"X","tip":"Kylan cuts under first. Justin breaks out behind him. Throw it to the sideline.","routes":{"X":[[-11,1.5],[-1,3.5]],"S":[[-6,5],[-13,5]],"Z":[[12,11],[13.5,8]],"T":[[5,0.5],[9,2.5]]},"fakeBlock":1,"jobs":{"X":"Run 2 yards, cut inside fast, just under Justin.","S":"Run 5 yards behind Kylan's cut, break to the left sideline.","Z":"Run 11 yards hard, stop, come back to the sideline.","T":"Fake block, then run to the right flat."},"core":false,"nearSpy":false},
    {"id":"s_tripsout","name":"Justin Trips Out","formation":"trips","situations":["first","medium"],"throw":"easy","reads":[{"role":"S","type":"quick"},{"role":"Z","type":"cross"},{"role":"X","type":"curl"}],"hot":"T","tip":"Brian crosses in front of Justin. Throw the out early, low and outside.","routes":{"X":[[-12,11],[-13.5,8]],"S":[[8,7],[13,7]],"Z":[[11,4],[-2,11]],"T":[[-1,4]]},"fakeBlock":1,"jobs":{"X":"Run 11 yards hard, stop, come back to the sideline.","S":"Run 7 yards behind Brian's cut, break to the sideline.","Z":"Run 4 yards, angle inside across Justin to 11 yards. Catch and run.","T":"Fake block, slide left, turn around at 4 yards."},"core":false,"nearSpy":false},
    {"id":"t_screen","name":"Jaydon Screen","situations":["first","medium","long"],"throw":"easy","reads":[{"role":"T","type":"quick"},{"role":"Z","type":"curl"},{"role":"S","type":"curl"}],"hot":"T","tip":"Throw to Jaydon as soon as he turns. Kylan leads the way.","routes":{"X":[[-11,3],[-9,5]],"S":[[6,7],[7,6]],"Z":[[12,12],[13.5,9]],"T":[[-8,-1.5],[-9,2]]},"fakeBlock":2,"jobs":{"X":"Take 3 steps, then block the first defender who comes at Jaydon.","S":"Run 7 yards, turn around.","Z":"Run 12 yards hard, stop, come back to the sideline.","T":"Hold the block for 2 seconds, slide left, catch it, follow Kylan."},"core":false,"nearSpy":false},
    {"id":"t_option","name":"Jaydon Trips Option","formation":"trips","situations":["first","short","medium"],"throw":"easy","reads":[{"role":"T","type":"curl"},{"role":"S","type":"quick"},{"role":"Z","type":"cross"}],"hot":"S","tip":"Watch {onJaydon}. Throw when Jaydon turns away from him.","routes":{"X":[[-12,12],[-13.5,9]],"S":[[9.5,1.5],[12.5,3.5]],"Z":[[12,12],[-1,12]],"T":[[3,6],[7,6]]},"fakeBlock":1,"jobs":{"X":"Run 12 yards hard, stop, come back to the sideline.","S":"Run to the right flat. Ball comes fast.","Z":"Run 12 yards, cut inside over Jaydon. Keep running after the catch.","T":"Fake block, run 6 yards. {onJaydon} inside? Break out. {onJaydon} outside? Stop, turn around."},"core":false,"nearSpy":false},
    {"id":"t_rub","name":"Jaydon Stack Rub","formation":"stack","situations":["short","goal"],"throw":"easy","reads":[{"role":"T","type":"quick"},{"role":"X","type":"quick"},{"role":"Z","type":"deep"}],"hot":"T","tip":"Throw the flat at once.","routes":{"X":[[-8.5,2],[-4,7]],"S":[[8,4],[12.5,4]],"Z":[[-13,3],[-13,19]],"T":[[-5,0.5],[-10,2.5]]},"fakeBlock":1,"jobs":{"X":"Run 2 yards, cut inside fast across Jaydon's path.","S":"Run 4 yards, break to the sideline.","Z":"Line up behind and outside Kylan. Sprint to the back corner.","T":"Fake block, then run to the left flat under Kylan."},"core":false,"nearSpy":false},
    // Scheme plays (crossers, rubs, stacks) that free a receiver without a matchup read; each passed play-reviewer, play-coach and the simulator.
    {"id":"c_jslants","scheme":true,"name":"Justin Stack Cross Slants","formation":"stack","situations":["first","short"],"throw":"medium","reads":[{"role":"S","type":"quick"},{"role":"X","type":"cross"},{"role":"T","type":"quick"}],"hot":"T","tip":"Justin runs under Kylan's slant. Hit Justin coming out of the cross, or Kylan over the top.","routes":{"X":[[-8.5,3],[5,8]],"S":[[8,2],[-10,3]],"Z":[[-13,22]],"T":[[3,0.5],[8,2]]},"fakeBlock":1,"jobs":{"X":"Run 3 yards, slant across the middle, deeper than Justin.","S":"Run 2 yards, run across the field under Kylan to the left sideline. Keep running.","Z":"Line up behind Kylan. Sprint deep. Take your defender with you.","T":"Fake block, then run to the right flat."},"core":false,"nearSpy":true},
    {"id":"c_jdrive","scheme":true,"name":"Justin Drive","situations":["short"],"throw":"easy","reads":[{"role":"S","type":"quick"},{"role":"Z","type":"cross"},{"role":"X","type":"curl"}],"hot":"T","tip":"Justin runs under Brian's dig. Lead Justin to the left, or hit Brian behind the spy.","routes":{"X":[[-12,13],[-13.5,10]],"S":[[3,2],[-10,3]],"Z":[[12,10],[-3,10]],"T":[[1,5]]},"fakeBlock":1,"jobs":{"X":"Run 13 yards hard, stop, come back to the sideline.","S":"Run left just past the line, under Brian. Catch and keep running.","Z":"Run 10 yards, cut inside behind the spy.","T":"Fake block, then sit 5 yards up in the middle."},"core":false,"nearSpy":true},
    {"id":"c_kover","name":"Kylan Over","situations":["first","medium"],"throw":"medium","reads":[{"role":"X","type":"cross"},{"role":"Z","type":"deep"},{"role":"S","type":"cross"}],"hot":"T","tip":"Kylan crosses over Justin. Throw ahead of Kylan into the space Brian clears, or Justin underneath.","routes":{"X":[[-12,7],[-5,11],[10,13]],"S":[[6,7],[-9,7]],"Z":[[12.5,24]],"T":[[-5,0.5],[-9,2]]},"fakeBlock":1,"jobs":{"X":"Run 7 yards, then angle across the field to the right, 13 yards deep.","S":"Run 7 yards, cut inside across the middle, under Kylan.","Z":"Sprint deep. Clear out the right side.","T":"Fake block, then run to the left flat."},"core":false,"nearSpy":false},
    {"id":"c_tcriss","scheme":true,"name":"Jaydon Trips Criss-Cross","formation":"trips","situations":["goal"],"throw":"easy","reads":[{"role":"T","type":"deep"},{"role":"S","type":"quick"},{"role":"X","type":"cross"}],"hot":"S","tip":"Jaydon and Justin cross at the snap. Hit Jaydon toward the back corner, or Justin slanting inside.","routes":{"X":[[-12,6],[-5,6]],"S":[[7,2],[1,5]],"Z":[[12,5],[12.5,4]],"T":[[6,3],[10,8]]},"fakeBlock":1,"jobs":{"X":"Run 6 yards, cut inside.","S":"Run 2 yards, slant inside under Jaydon. Ball comes fast.","Z":"Run 5 yards, stop, turn back to the sideline.","T":"Fake block, then angle out to the back corner, over Justin."},"core":false,"nearSpy":false},
    {"id":"c_jwheel","scheme":true,"name":"Justin Twins Wheel","formation":"twins","situations":["long","redzone"],"throw":"medium","reads":[{"role":"S","type":"deep"},{"role":"X","type":"cross"},{"role":"Z","type":"deep"}],"hot":"T","tip":"Kylan slants inside over Justin's release. Throw Justin up the sideline early, or Kylan on the slant.","routes":{"X":[[-12,4],[-3,10]],"S":[[-10,1.5],[-13.5,5],[-13.5,22]],"Z":[[12.5,24]],"T":[[6,0.5],[10,2]]},"fakeBlock":1,"jobs":{"X":"Run 4 yards, slant inside, over Justin's release.","S":"Run under Kylan toward the sideline, then turn up it.","Z":"Sprint deep down the sideline.","T":"Fake block, then run to the right flat."},"core":false,"nearSpy":false},
    {"id":"c_jrubcorner","scheme":true,"name":"Justin Trips Flag","formation":"trips","situations":["long","redzone"],"throw":"medium","reads":[{"role":"S","type":"deep"},{"role":"Z","type":"quick"},{"role":"T","type":"curl"}],"hot":"T","tip":"Brian slants inside over Justin. Throw Justin the corner high and outside, or Brian on the slant.","routes":{"X":[[-12.5,22]],"S":[[10,4],[14,13],[14,20]],"Z":[[12,3],[4,9]],"T":[[1,5]]},"fakeBlock":1,"jobs":{"X":"Sprint deep. Clear out the left side.","S":"Run 4 yards behind Brian, angle to the corner, then up the sideline.","Z":"Run 3 yards, slant inside. Keep running across.","T":"Fake block, run 5 yards, sit, face the QB."},"core":false,"nearSpy":false},
    {"id":"c_tstackseam","name":"Jaydon Stack Seam","formation":"stack","situations":["first","medium","redzone"],"throw":"medium","reads":[{"role":"T","type":"deep"},{"role":"X","type":"quick"},{"role":"S","type":"curl"}],"hot":"X","tip":"Kylan slants in front of Jaydon. Throw Jaydon high over the spy, or Kylan on the slant.","routes":{"X":[[-8.5,2],[-3,5]],"S":[[8,6],[7,5]],"Z":[[-13.5,22]],"T":[[-6,3],[-6.5,16]]},"fakeBlock":1,"jobs":{"X":"Run 2 yards, slant inside, in front of Jaydon.","S":"Run 6 yards, turn around.","Z":"Line up behind Kylan. Sprint deep down the sideline. Take your defender with you.","T":"Fake block, slip outside Kylan's slant, then sprint straight up the field."},"core":false,"nearSpy":true},
    {"id":"c_khookgo","name":"Kylan Hook and Go","situations":["first","long","redzone"],"throw":"easy","reads":[{"role":"X","type":"double"},{"role":"T","type":"quick"},{"role":"S","type":"quick"}],"hot":"T","tip":"Pump as Kylan turns back to you, then throw deep as he turns up. Blitz? Jaydon in the flat at once.","routes":{"X":[[-12,10],[-10.5,8.5],[-12.5,24]],"S":[[6,5],[12,5]],"Z":[[12,12],[13.5,9]],"T":[[-5,0.5],[-9,2]]},"fakeBlock":1,"jobs":{"X":"Run 10 yards hard, stop, turn back to the QB. When he pumps, turn up and sprint deep.","S":"Run 5 yards, break to the sideline.","Z":"Run 12 yards hard, stop, come back to the sideline.","T":"Fake block, then run to the left flat."},"core":false,"nearSpy":false},
  ];

  // All-time QB playbook (Lucas throws, Alfonso is a fifth receiver). Every play has book: 'lucas'
  // and routes and jobs for X, S, Z, T and A. Each passed play-reviewer and play-coach review.
  const LUCAS_PLAYS = [
    {"book":"lucas","core":false,"nearSpy":false,"fakeBlock":1,"id":"l_k_switch","name":"Kylan Stack Switch","formation":"stack","situations":["first","medium"],"throw":"medium","reads":[{"role":"X","type":"curl"},{"role":"Z","type":"cross"},{"role":"T","type":"curl"}],"hot":"T","tip":"Kylan and Brian cross at the snap. Throw the comeback to Kylan, or Brian over the middle.","routes":{"X":[[-12,6],[-13,11],[-14,9]],"S":[[8.5,20]],"Z":[[-10,2],[2,10]],"T":[[-1,5]],"A":[[5,0],[8,2]]},"jobs":{"X":"Release outside of Brian, run 11 yards, stop, come back to the sideline.","S":"Sprint straight up the field. Deep shot.","Z":"Release inside under Kylan, then angle across the middle at 10 yards.","T":"Fake block, then sit 5 yards up in the middle.","A":"Block any blitzer. No blitz? Run to the right flat."}},
    {"book":"lucas","core":false,"nearSpy":false,"fakeBlock":1,"id":"l_s_twinsrub","name":"Justin Twins Rub","formation":"twins","situations":["short","redzone","goal"],"throw":"easy","reads":[{"role":"S","type":"quick"},{"role":"X","type":"cross"},{"role":"A","type":"curl"}],"hot":"X","tip":"Kylan cuts under first. Justin breaks out behind the cut. Throw it to the sideline.","routes":{"X":[[-11,1.5],[-2,3]],"S":[[-6,5],[-13,5]],"Z":[[12,11],[13.5,8]],"T":[[5,0.5],[9,2.5]],"A":[[2,5]]},"jobs":{"X":"Run 2 yards, cut inside fast, just under Justin.","S":"Run 5 yards behind Kylan's cut, break to the left sideline.","Z":"Run 11 yards hard, stop, come back to the sideline.","T":"Fake block, then run to the right flat.","A":"Block any blitzer. No blitz? Sit 5 yards up in the middle."}},
    {"book":"lucas","core":false,"nearSpy":false,"fakeBlock":1,"id":"l_b_screen","name":"Brian Stack Screen","formation":"stack","situations":["first","short"],"throw":"easy","reads":[{"role":"Z","type":"quick"},{"role":"S","type":"quick"},{"role":"X","type":"deep"}],"hot":"Z","tip":"Throw to Brian at the snap. Kylan and Jaydon clear the way.","routes":{"X":[[-11,2.5],[-9,14]],"S":[[8,5],[13,5]],"Z":[[-14.5,-1],[-13.5,8]],"T":[[-5,0],[-7.5,3]],"A":[[5,3.5]]},"jobs":{"X":"Block the first defender at Brian. No throw after 2 seconds? Sprint deep.","S":"Run 5 yards, break to the sideline.","Z":"Step back to the sideline, catch it, run up the field.","T":"Fake block, then run left and block the next defender.","A":"Run 4 yards up, drift right and sit. Take {onAlfonso} away from Brian."}},
    {"book":"lucas","core":false,"nearSpy":false,"fakeBlock":1,"id":"l_k_bshoulder","name":"Kylan Back Shoulder","situations":["medium","long","redzone"],"throw":"medium","reads":[{"role":"X","type":"deep"},{"role":"Z","type":"cross"},{"role":"T","type":"quick"}],"hot":"T","tip":"Throw before Kylan turns, low and outside to his back shoulder.","routes":{"X":[[-12.5,10],[-13,15],[-12.5,13.5]],"S":[[6,5],[12,5]],"Z":[[12,10],[1,10]],"T":[[-5,0.5],[-9,2.5]],"A":[[1.5,5]]},"jobs":{"X":"Sprint up the sideline. At 15 yards, turn back for the ball.","S":"Run 5 yards, break to the sideline.","Z":"Run 10 yards, cut inside, cross the middle. Catch and keep running.","T":"Fake block, then run to the left flat.","A":"Block any blitzer. No blitz? Sit 5 yards up in the middle."}},
    {"book":"lucas","core":false,"nearSpy":false,"fakeBlock":1,"id":"l_b_stackdig","name":"Brian Stack Dig","formation":"stack","situations":["first","medium","redzone","long"],"throw":"medium","reads":[{"role":"Z","type":"cross"},{"role":"X","type":"quick"},{"role":"T","type":"quick"}],"hot":"X","tip":"Brian cuts inside at 11 yards. Lead Brian across the middle. Shot: Justin deep.","routes":{"X":[[-8.5,3],[-4,7]],"S":[[8.5,20]],"Z":[[-13,11],[-1,12]],"T":[[-6,0],[-11,2]],"A":[[4,0.5],[9,1.5]]},"jobs":{"X":"Run 3 yards, cut inside fast.","S":"Sprint straight up the field. Deep shot.","Z":"Line up behind Kylan. Run 11 yards, cut inside. Catch and keep running.","T":"Fake block, then run to the left flat.","A":"Block any blitzer. No blitz? Chip, then run to the right flat."}},
    {"book":"lucas","core":false,"nearSpy":false,"fakeBlock":1,"id":"l_s_option","name":"Justin Option","situations":["first","short","medium"],"throw":"medium","reads":[{"role":"S","type":"quick"},{"role":"Z","type":"cross"},{"role":"T","type":"quick"}],"hot":"T","tip":"Watch {onJustin}. Throw as Justin breaks open, low and outside.","routes":{"X":[[-12,7],[-13.5,4.5]],"S":[[6,6],[12,6]],"Z":[[12,12],[-2,12]],"T":[[-5,0.5],[-9,2.5]],"A":[[-1,4]]},"jobs":{"X":"Run 7 yards, stop, turn back to the sideline.","S":"Run 6 yards. {onJustin} inside? Break out. {onJustin} outside? Stop, turn around.","Z":"Run 12 yards, cut inside, cross the middle. Catch and keep running.","T":"Fake block, then run to the left flat.","A":"Block any blitzer. No blitz? Sit 4 yards up, just left of the middle."}},
    {"book":"lucas","core":false,"nearSpy":false,"fakeBlock":1,"id":"l_deepcross","name":"Brian Deep Cross","situations":["first","long","redzone"],"throw":"medium","reads":[{"role":"Z","type":"cross"},{"role":"X","type":"deep"},{"role":"T","type":"curl"}],"hot":"T","tip":"Lead Brian across the field, away from {onBrian}.","routes":{"X":[[-12,25]],"S":[[6,4],[12,4]],"Z":[[12,8],[-8,17]],"T":[[-4,5]],"A":[[3,5]]},"jobs":{"X":"Sprint deep. Clear out the left side.","S":"Run 4 yards, break to the sideline.","Z":"Run 8 yards, then cross deep to the left.","T":"Fake block, then turn around at 5 yards.","A":"Block any blitzer. No blitz? Sit 5 yards up, just right of the middle."}},
    {"book":"lucas","core":false,"nearSpy":false,"fakeBlock":1,"id":"l_kfade","name":"Kylan Fade","situations":["goal"],"throw":"medium","reads":[{"role":"X","type":"deep"},{"role":"T","type":"quick"},{"role":"A","type":"curl"}],"hot":"T","tip":"Throw it high and outside. Only Kylan can get it.","routes":{"X":[[-12.5,4],[-13.5,10]],"S":[[8.5,1],[10,2]],"Z":[[12,3],[6,7]],"T":[[-6,0.5],[-10,2]],"A":[[1,4]]},"jobs":{"X":"Run to the back corner.","S":"Run to the right flat.","Z":"Run 3 yards, cut inside.","T":"Fake block, then run to the left flat.","A":"Run 4 yards to the middle, sit, box out {onAlfonso}."}},
    {"book":"lucas","core":false,"nearSpy":false,"fakeBlock":1,"id":"l_quickout","name":"Justin Quick Out","situations":["short","goal"],"throw":"easy","reads":[{"role":"S","type":"quick"},{"role":"T","type":"curl"},{"role":"X","type":"quick"}],"hot":"S","tip":"Alfonso runs just under Justin. Throw the out early, low and outside.","routes":{"X":[[-12,3],[-6,9]],"S":[[6,5],[12,5]],"Z":[[12,22]],"T":[[-3,5]],"A":[[5,0.5],[9,2]]},"jobs":{"X":"Run 3 yards, cut inside.","S":"Run 5 yards, break to the sideline. Ball comes fast.","Z":"Sprint deep. Take {onBrian} with you.","T":"Fake block, then turn around at 5 yards.","A":"Run to the right flat, just under Justin's path."}},
    {"book":"lucas","core":false,"nearSpy":false,"fakeBlock":1,"id":"l_mesh","name":"Brian Crosser","situations":["short","medium"],"throw":"medium","reads":[{"role":"Z","type":"cross"},{"role":"X","type":"cross"},{"role":"T","type":"curl"}],"hot":"Z","tip":"Brian crosses over Alfonso. Lead Brian left, or hit Kylan crossing deeper.","routes":{"X":[[-8,9],[9,9]],"S":[[6,10],[12,17]],"Z":[[9,2],[-10,3]],"T":[[-3,6]],"A":[[3,0.5],[8,1.5]]},"jobs":{"X":"Cross the field at 9 yards, deeper than Brian.","S":"Run 10 yards, then angle to the corner.","Z":"Cross the field at 3 yards, just past Alfonso. Keep running.","T":"Fake block, then turn around at 6 yards.","A":"Block any blitzer. No blitz? Chip for one count, then run to the right flat."}},
    {"book":"lucas","nearSpy":false,"core":false,"fakeBlock":1,"id":"la_sit","name":"Alfonso Box-Out Sit","situations":["first","short","medium"],"throw":"easy","reads":[{"role":"A","type":"curl"},{"role":"X","type":"cross"},{"role":"T","type":"quick"}],"hot":"T","tip":"Alfonso sits at 5 yards with {onAlfonso} on his back. Throw to his shoulder away from the defender.","routes":{"X":[[-12,12],[0,12]],"S":[[6,4],[12,4]],"Z":[[12,12],[13.5,9]],"T":[[-5,0.5],[-10,2.5]],"A":[[3,5],[2.5,4]]},"jobs":{"X":"Run 12 yards, cut inside to the middle, deeper than Alfonso.","S":"Run 4 yards, break to the sideline. Take {onJustin} with you.","Z":"Run 12 yards hard, stop, come back to the sideline.","T":"Fake block, then run to the left flat.","A":"Run 5 yards, stop, turn, keep {onAlfonso} on your back. Big target."}},
    {"book":"lucas","nearSpy":false,"core":false,"fakeBlock":1,"id":"la_chipflat","name":"Alfonso Trips Chip Flat","formation":"trips","situations":["first","short","redzone","goal"],"throw":"easy","reads":[{"role":"A","type":"quick"},{"role":"X","type":"quick"},{"role":"T","type":"curl"}],"hot":"A","tip":"Alfonso chips, then slips to the flat behind Kylan. Throw it early, out in front.","routes":{"X":[[-12,3],[-6,8]],"S":[[8,3],[13,3.5]],"Z":[[12,12],[2,12]],"T":[[4,5]],"A":[[-6,0.5],[-10,2.5]]},"jobs":{"X":"Run 3 yards, cut inside fast. Your path slows {onAlfonso}.","S":"Run 5 yards, break to the sideline.","Z":"Run 12 yards, cut inside, cross the middle.","T":"Fake block, then turn around at 5 yards.","A":"Chip for one count, then run to the left flat. Catch it and turn up."}},
    {"book":"lucas","nearSpy":false,"core":false,"fakeBlock":1,"id":"la_goalbox","name":"Alfonso Twins Goal Box","formation":"twins","situations":["goal"],"throw":"easy","reads":[{"role":"A","type":"curl"},{"role":"Z","type":"quick"},{"role":"X","type":"deep"}],"hot":"T","tip":"Alfonso sits in the end zone with {onAlfonso} on his back. Throw to his shoulder away from the defender.","routes":{"X":[[-12.5,4],[-13.5,10]],"S":[[-5.5,3],[-11,3]],"Z":[[12,3],[6,8]],"T":[[5,0.5],[9,2]],"A":[[-1,6],[-1.5,5]]},"jobs":{"X":"Run to the back corner.","S":"Run 4 yards, break to the sideline.","Z":"Run 3 yards, cut inside fast.","T":"Fake block, then run to the right flat.","A":"Run 6 yards into the end zone, turn, keep {onAlfonso} behind you."}},
    {"book":"lucas","nearSpy":false,"core":false,"fakeBlock":2,"id":"la_jscreen","name":"Jaydon Lead Screen","situations":["medium","long"],"throw":"easy","reads":[{"role":"T","type":"quick"},{"role":"Z","type":"curl"},{"role":"S","type":"curl"}],"hot":"T","tip":"Throw to Jaydon on the turn. Alfonso and Kylan lead the way.","routes":{"X":[[-11.5,3],[-9.5,4]],"S":[[6,6],[7,5]],"Z":[[12,12],[13.5,9]],"T":[[-7,-1.5],[-8,7]],"A":[[-1,1.5],[-5,3]]},"jobs":{"X":"Take 3 steps, then block {onKylan}. Keep that defender outside.","S":"Run 6 yards, turn around.","Z":"Run 12 yards hard, stop, come back to the sideline.","T":"Hold the block for 2 seconds, slide left, catch it, follow Alfonso.","A":"Run left along the line. Block the first defender who comes at Jaydon."}},
    {"book":"lucas","nearSpy":false,"core":false,"fakeBlock":1,"id":"la_jet","name":"Brian Trips Jet","formation":"trips","situations":["short","medium"],"throw":"easy","reads":[{"role":"Z","type":"quick"},{"role":"T","type":"curl"},{"role":"S","type":"deep"}],"hot":"Z","tip":"Toss it to Brian crossing in front of you. Alfonso and Kylan lead the way left.","routes":{"X":[[-11.5,3],[-10.5,5]],"S":[[8.5,20]],"Z":[[6,1],[-5,1],[-8,2.5],[-9,9]],"T":[[4,5]],"A":[[-7,3]]},"jobs":{"X":"Take 2 steps, then block {onKylan}. Keep that defender outside.","S":"Sprint straight up the field. Deep shot.","Z":"Sprint left just past the line. Catch it, follow Alfonso, turn up.","T":"Fake block, then turn around at 5 yards.","A":"Run left and block the first defender who comes at Brian."}},
    {"id":"lq_mesh","name":"Justin Trips Mesh","book":"lucas","formation":"trips","situations":["short","medium"],"throw":"easy","reads":[{"role":"S","type":"cross"},{"role":"A","type":"quick"},{"role":"Z","type":"cross"}],"hot":"A","tip":"Watch the crossing point. Hit Justin coming out of the traffic.","routes":{"X":[[-12,22]],"S":[[5,4],[-9,5]],"Z":[[12,12],[-3,12]],"T":[[3,8]],"A":[[-1,2],[9,3]]},"fakeBlock":1,"jobs":{"X":"Sprint deep. Take {onKylan} with you.","S":"Cross left at 5 yards, just over Alfonso. Keep running.","Z":"Run 12 yards, cut inside across the middle. Keep running after the catch.","T":"Fake block, run 8 yards up the middle, sit.","A":"Cross right at 2 yards, brush past Justin. Turn up after the catch."},"core":false,"nearSpy":false},
    {"id":"lq_glance","name":"Kylan Twins Glance","book":"lucas","formation":"twins","situations":["long","redzone"],"throw":"hard","reads":[{"role":"X","type":"deep"},{"role":"Z","type":"curl"},{"role":"T","type":"curl"}],"hot":"A","tip":"Throw as Kylan breaks inside, before {onKylan} turns. Lead Kylan up the middle.","routes":{"X":[[-12,7],[-6,22]],"S":[[-5.5,4],[-13,4]],"Z":[[12,14],[13.5,11]],"T":[[4,6]],"A":[[-1,3]]},"fakeBlock":1,"jobs":{"X":"Run 7 yards, then angle deep toward the middle. Ball comes early.","S":"Run 4 yards, break to the left sideline. Pull {onJustin} wide.","Z":"Run 14 yards hard, stop, come back to the sideline.","T":"Fake block, then turn around at 6 yards.","A":"Chip the first rusher, then sit at 3 yards in the middle."},"core":false,"nearSpy":false},
    {"id":"lq_sluggo","name":"Brian Stack Slant and Go","book":"lucas","formation":"stack","situations":["first","long"],"throw":"medium","reads":[{"role":"Z","type":"double"},{"role":"X","type":"cross"},{"role":"T","type":"curl"}],"hot":"T","tip":"Pump the slant. Wait for Brian to turn up, then throw far and let Brian run under it.","routes":{"X":[[-8.5,12],[2,12]],"S":[[8,5],[13,5]],"Z":[[-11,4],[-11.5,6],[-11.5,24]],"T":[[-1,5]],"A":[[6,1.5],[9.5,1.5]]},"fakeBlock":1,"jobs":{"X":"Run 12 yards, cut inside across the middle.","S":"Run 5 yards, break to the sideline.","Z":"Run 4 yards, slant inside, sell it, then turn up and sprint deep.","T":"Fake block, then sit at 5 yards in the middle.","A":"Chip the first rusher, then slide to the right flat."},"core":false,"nearSpy":false},
    {"id":"lq_tpop","name":"Jaydon Trips Pop","book":"lucas","formation":"trips","situations":["short","goal"],"throw":"medium","reads":[{"role":"T","type":"curl"},{"role":"X","type":"deep"},{"role":"S","type":"quick"}],"hot":"S","tip":"Throw over {onJaydon} as Jaydon turns. Put it on the numbers.","routes":{"X":[[-13,6],[-13.5,14]],"S":[[8,3],[11,3]],"Z":[[12,5],[14,10]],"T":[[3,7]],"A":[[-5,0.5],[-9,2]]},"fakeBlock":1,"jobs":{"X":"Sprint deep along the left sideline. Go up and win the ball.","S":"Run 3 yards, break to the sideline. Ball comes fast.","Z":"Run 5 yards, then angle up toward the sideline. Take {onBrian} wide.","T":"Fake block, run 7 yards up the middle, turn around.","A":"Chip the first rusher, then slide to the left flat."},"core":false,"nearSpy":false},
    {"book":"lucas","core":false,"nearSpy":false,"fakeBlock":1,"id":"lc_kscissors","name":"Kylan Stack Scissors","formation":"stack","situations":["first","long","redzone"],"throw":"medium","reads":[{"role":"X","type":"deep"},{"role":"Z","type":"deep"},{"role":"T","type":"quick"}],"hot":"T","tip":"Kylan and Brian cross at 12 yards. Throw Kylan the corner high and outside, or Brian on the post.","routes":{"X":[[-8.5,9],[-14,17]],"S":[[8,6],[7,5]],"Z":[[-13,10],[-4,22]],"T":[[-6,0.5],[-10,2.5]],"A":[[4,0.5],[8,2]]},"jobs":{"X":"Run 9 yards, then angle to the corner, under Brian.","S":"Run 6 yards, turn around.","Z":"Line up behind Kylan. Run 10 yards, then angle deep to the middle, over Kylan.","T":"Fake block, then run to the left flat.","A":"Block any blitzer. No blitz? Run to the right flat."}},
    {"book":"lucas","core":false,"nearSpy":false,"fakeBlock":1,"id":"lc_adrive","scheme":true,"name":"Alfonso Drive","situations":["short"],"throw":"easy","reads":[{"role":"A","type":"quick"},{"role":"Z","type":"cross"},{"role":"T","type":"curl"}],"hot":"A","tip":"Alfonso drags under Brian's dig. Lead Alfonso to the left, or hit Brian over the middle.","routes":{"X":[[-12.5,24]],"S":[[6.5,18]],"Z":[[12,10],[-3,10]],"T":[[-1,6]],"A":[[1,2],[-9,3]]},"jobs":{"X":"Sprint deep. Clear out the left side.","S":"Sprint straight up the field. Clear out.","Z":"Run 10 yards, cut inside across the middle. Catch and keep running.","T":"Fake block, then sit 6 yards up in the middle.","A":"Run left just past the line, under Brian. Catch and turn up."}},
    {"book":"lucas","core":false,"nearSpy":false,"fakeBlock":1,"id":"lc_bwheel","name":"Brian Trips Slant-Wheel","formation":"trips","situations":["short","redzone"],"throw":"medium","reads":[{"role":"Z","type":"quick"},{"role":"S","type":"deep"},{"role":"T","type":"curl"}],"hot":"T","tip":"Hit Brian on the slant, or throw early to Justin up the sideline.","routes":{"X":[[-12,12],[-13.5,9]],"S":[[10.5,0],[13.5,4],[13.5,12]],"Z":[[12,3],[6,8]],"T":[[1,5]],"A":[[-6,0.5],[-10,2]]},"jobs":{"X":"Run 12 yards hard, stop, come back to the sideline.","S":"Run under Brian toward the sideline, then turn up it.","Z":"Run 3 yards, slant inside. Catch and keep running.","T":"Fake block, then sit 5 yards up in the middle.","A":"Block any blitzer. No blitz? Run to the left flat."}},
    {"book":"lucas","core":false,"nearSpy":false,"fakeBlock":1,"id":"lc_tcriss","scheme":true,"name":"Jaydon Goal Criss-Cross","situations":["goal"],"throw":"easy","reads":[{"role":"T","type":"cross"},{"role":"A","type":"quick"},{"role":"X","type":"deep"}],"hot":"S","tip":"Jaydon and Alfonso cross at the snap. Hit Jaydon at the back of the end zone, or Alfonso in the left flat.","routes":{"X":[[-12.5,4],[-13.5,10]],"S":[[9,1],[12,2]],"Z":[[12.5,4],[13.5,10]],"T":[[1,4],[7,9]],"A":[[-1,1.5],[-8,3]]},"jobs":{"X":"Run to the back corner.","S":"Run to the right flat.","Z":"Run to the back corner. Take your defender with you.","T":"Fake block, then cross over Alfonso to the back of the end zone.","A":"Cross under Jaydon to the left flat. Catch and turn up."}},
    {"book":"lucas","core":false,"nearSpy":false,"fakeBlock":1,"id":"lc_tstackseam","scheme":true,"name":"Jaydon Stack Seam","formation":"stack","situations":["first","medium"],"throw":"medium","reads":[{"role":"T","type":"deep"},{"role":"X","type":"quick"},{"role":"S","type":"curl"}],"hot":"S","tip":"Kylan slants in front of Jaydon. Throw Jaydon the seam past Kylan's slant, or Kylan on the slant.","routes":{"X":[[-8.5,3],[-2,6]],"S":[[8,6],[7,5]],"Z":[[-13,22]],"T":[[-3,14]],"A":[[5,0.5],[9,2]]},"jobs":{"X":"Run 3 yards, slant inside in front of Jaydon. Keep running.","S":"Run 6 yards, turn around.","Z":"Line up behind Kylan. Sprint deep. Take your defender with you.","T":"Fake block, then sprint straight up the middle, past Kylan's slant.","A":"Block any blitzer. No blitz? Run to the right flat."}},
    {"book":"lucas","core":false,"nearSpy":false,"fakeBlock":1,"id":"lc_tpivot","scheme":true,"name":"Jaydon Pivot Out","formation":"trips","situations":["short"],"throw":"medium","reads":[{"role":"T","type":"double"},{"role":"S","type":"quick"},{"role":"Z","type":"deep"}],"hot":"S","tip":"Justin slants over Jaydon. Hit Jaydon as he pivots back out, or Justin inside.","routes":{"X":[[-12,10],[-3,10]],"S":[[7,2],[2,7]],"Z":[[12.5,24]],"T":[[4.5,4],[3.5,4.2],[10,4]],"A":[[-5,0.5],[-9,2]]},"jobs":{"X":"Run 10 yards, cut inside.","S":"Run 2 yards, slant inside over Jaydon.","Z":"Sprint deep. Take your defender with you.","T":"Fake block, run 4 yards, step inside, then pivot back out to the sideline.","A":"Block any blitzer. No blitz? Run to the left flat."}},
    {"book":"lucas","core":false,"nearSpy":false,"fakeBlock":1,"id":"lc_khookgo","name":"Kylan Hook and Go","situations":["first","long","redzone"],"throw":"easy","reads":[{"role":"X","type":"double"},{"role":"T","type":"quick"},{"role":"S","type":"quick"}],"hot":"T","tip":"Pump as Kylan turns back to you, then throw deep as he turns up. Blitz? Jaydon in the flat at once.","routes":{"X":[[-12,10],[-10.5,8.5],[-12.5,24]],"S":[[6,5],[12,5]],"Z":[[12,12],[13.5,9]],"T":[[-5,0.5],[-9,2]],"A":[[2.5,4]]},"jobs":{"X":"Run 10 yards hard, stop, turn back to the QB. When he pumps, turn up and sprint deep.","S":"Run 5 yards, break to the sideline.","Z":"Run 12 yards hard, stop, come back to the sideline.","T":"Fake block, then run to the left flat.","A":"Block any blitzer. No blitz? Run 4 yards, sit, face the QB."}},
    {"book":"lucas","core":false,"nearSpy":false,"fakeBlock":1,"id":"lc_kdigseam","name":"Kylan Dig Seam","situations":["first","medium"],"throw":"medium","reads":[{"role":"X","type":"cross"},{"role":"S","type":"deep"},{"role":"T","type":"quick"}],"hot":"T","tip":"Kylan's dig first. If Justin gets a step up the middle, throw him deep.","routes":{"X":[[-12,11],[2,11]],"S":[[6.5,22]],"Z":[[12,12],[13.5,9]],"T":[[-5,0.5],[-9,2]],"A":[[2.5,4]]},"jobs":{"X":"Run 11 yards, cut inside.","S":"Sprint straight up the field.","Z":"Run 12 yards hard, stop, come back to the sideline.","T":"Fake block, then run to the left flat.","A":"Block any blitzer. No blitz? Run 4 yards, sit, face the QB."}},
    {"book":"lucas","core":false,"nearSpy":false,"fakeBlock":1,"id":"lc_bdigseam","name":"Brian Dig Seam","situations":["first","medium"],"throw":"medium","reads":[{"role":"Z","type":"cross"},{"role":"T","type":"deep"},{"role":"S","type":"quick"}],"hot":"S","tip":"Lead Brian across the middle. If Jaydon gets a step up the left side, throw him deep.","routes":{"X":[[-12.5,24]],"S":[[6,4],[12,4]],"Z":[[12,11],[1,11]],"T":[[-5,4],[-5.5,18]],"A":[[2.5,4]]},"jobs":{"X":"Sprint deep. Clear out the left side.","S":"Run 4 yards, break to the sideline.","Z":"Run 11 yards, cut inside, settle just past the middle. Catch and keep running.","T":"Fake block, slide left, then sprint straight up the field.","A":"Block any blitzer. No blitz? Run 4 yards, sit, face the QB."}},
    {"book":"lucas","core":false,"nearSpy":false,"fakeBlock":1,"id":"lc_khitch","name":"Kylan Hitch","situations":["short"],"throw":"easy","reads":[{"role":"X","type":"curl"},{"role":"T","type":"deep"},{"role":"S","type":"quick"}],"hot":"S","tip":"Throw at Kylan's outside shoulder as he turns. If Jaydon gets a step, throw him deep.","routes":{"X":[[-12,7],[-13.5,5]],"S":[[6,4],[12,4]],"Z":[[12.5,24]],"T":[[-3,4],[-3,18]],"A":[[2.5,4]]},"jobs":{"X":"Run 7 yards, stop, turn back to the sideline.","S":"Run 4 yards, break to the sideline.","Z":"Sprint deep. Clear out the right side.","T":"Fake block, then sprint up the field.","A":"Block any blitzer. No blitz? Run 4 yards, sit, face the QB."}},
  ];

  const BOOKS = { alfonso: PLAYS, lucas: LUCAS_PLAYS };
  const bookOf = (play) => (play && play.book === 'lucas' ? 'lucas' : 'alfonso');
  const rolesOf = (play) => CONFIG.books[bookOf(play)].roles;
  const playById = (id) => PLAYS.find((p) => p.id === id) || LUCAS_PLAYS.find((p) => p.id === id);

  // ---- Matchups ----
  // m = { onKylan, onBrian, onJustin?, onJaydon? }.
  // onKylan and onBrian are null at the start of a drive, before the QB has seen the defense ("not set").
  // onJustin and onJaydon default to the locked pair; "Map all" can change them.
  // The fifth defender is whoever is left: the spy in the Alfonso QB tab, on Alfonso in the Lucas QB tab.
  const DEFENDERS = CONFIG.movers.concat([CONFIG.locked.Justin, CONFIG.locked.Jaydon]);
  const NOT_SET = { onKylan: null, onBrian: null };
  // NONE: the app's default. No matchups at all: plays are picked on our players' strengths alone,
  // and the text never names a defender ("your defender", "Justin's defender", "the spy").
  const NONE = { none: true };
  const full = (m) => m.none ? { onKylan: null, onBrian: null, onJustin: null, onJaydon: null } : ({ onKylan: m.onKylan || null, onBrian: m.onBrian || null,
    onJustin: m.onJustin || CONFIG.locked.Justin, onJaydon: m.onJaydon || CONFIG.locked.Jaydon });
  const isSet = (m) => !!(m && m.onKylan && m.onBrian);
  // The three defenders not on Justin or Jaydon: the ones who can be on Kylan, Brian or the fifth spot.
  function freeDefenders(m) {
    const f = full(m);
    return DEFENDERS.filter((d) => d !== f.onJustin && d !== f.onJaydon);
  }
  function spyOf(m) {
    if (!isSet(m)) return null;
    const f = full(m);
    return DEFENDERS.find((d) => ![f.onKylan, f.onBrian, f.onJustin, f.onJaydon].includes(d));
  }
  function guards(m) {
    const f = full(m);
    return { Kylan: f.onKylan, Brian: f.onBrian, Justin: f.onJustin, Jaydon: f.onJaydon, Alfonso: spyOf(m) };
  }
  // Pick a defender for Kylan or Brian. Picking the one already on the other swaps them.
  function setMatchup(m, slot, defender) {
    const other = slot === 'onKylan' ? 'onBrian' : 'onKylan';
    const next = Object.assign({}, m);
    if (next[other] === defender) next[other] = next[slot];
    next[slot] = defender;
    return next;
  }
  function validMatchups(m) {
    if (!m || typeof m !== 'object') return false;
    if (m.none) return true;
    const f = full(m);
    if (!DEFENDERS.includes(f.onJustin) || !DEFENDERS.includes(f.onJaydon) || f.onJustin === f.onJaydon) return false;
    if (!m.onKylan && !m.onBrian) return true; // not set yet
    const four = [f.onKylan, f.onBrian, f.onJustin, f.onJaydon];
    return four.every((d) => DEFENDERS.includes(d)) && new Set(four).size === 4;
  }

  // ---- Scoring ----
  const look1Name = (p) => CONFIG.names[p.reads[0].role];
  function readValue(read, m) {
    const who = CONFIG.names[read.role];
    const i = TYPES.indexOf(read.type);
    const d = guards(m)[who];
    // Not set yet: average over everyone who could be on this player, so the pick works against any of them.
    const edge = d ? EDGE[d][i] : m.none ? 0 : (() => { const f = freeDefenders(m); return f.reduce((t, x) => t + EDGE[x][i], 0) / f.length; })();
    return FIT[who][i] + edge;
  }
  // results: { id: { w, l } } from this game's marked calls (optional)
  function score(play, m, recent, results) {
    let s = readValue(play.reads[0], m) + 0.5 * readValue(play.reads[1], m);
    const l = look1Name(play);
    if (l === 'Kylan' || l === 'Brian') s += 1;
    s += THROW_BONUS[play.throw] || 0;
    if (play.nearSpy) s -= 1;
    if ((recent || []).slice(-CONFIG.recentWindow).includes(play.id)) s -= CONFIG.recentPenalty;
    const r = results && results[play.id];
    if (r) { s += CONFIG.workedBonus * Math.min(r.w, 2); if (r.l - r.w >= 2) s -= CONFIG.missedPenalty; }
    return s;
  }

  const SLOTS = {
    nobody: [['Brian'], ['Kylan'], ['Justin', 'Jaydon', 'Alfonso']],
    Brian: [['Kylan'], ['Justin'], ['Jaydon']],
    Kylan: [['Brian'], ['Justin'], ['Jaydon']],
    both: [['Justin'], ['Jaydon'], ['Justin', 'Jaydon']],
  };
  const DOUBLED = { nobody: [], Brian: ['Brian'], Kylan: ['Kylan'], both: ['Kylan', 'Brian'] };
  const STARS = ['Kylan', 'Brian'];
  const SPREAD = ['Justin', 'Jaydon', 'Alfonso'];

  const startsFor = (play) => (CONFIG.formations[play.formation || 'base'] || CONFIG.formations.base).starts;

  function candidates(situation, m, core, recent, plays, results) {
    return plays.filter((p) => p.situations.includes(situation) && (!core || p.core))
      .map((p, i) => ({ play: p, score: score(p, m, recent, results), look1: look1Name(p), order: i }));
  }

  // recent: array of play ids, oldest first. plays: the playbook (defaults to all plays).
  function suggest(situation, m, doubling, core, recent, plays, results) {
    recent = recent || [];
    plays = plays || PLAYS;
    doubling = SLOTS[doubling] ? doubling : 'nobody';
    const c = candidates(situation, m, core, recent, plays, results);
    const used = new Set();
    const best = (ok) => {
      let b = null;
      for (const x of c) if (!used.has(x.play.id) && ok(x) && (!b || x.score > b.score)) b = x;
      return b;
    };
    const out = [];
    const fresh = (x) => !recent.slice(-CONFIG.recentWindow).includes(x.play.id);
    for (const who of SLOTS[doubling]) {
      // Justin, Jaydon and Alfonso get open through scheme: their card prefers a play built for that (scheme: true)
      const schemeSlot = !who.some((w) => STARS.includes(w));
      const b = (schemeSlot && best((x) => who.includes(x.look1) && x.play.scheme && fresh(x))) ||
        best((x) => who.includes(x.look1)) ||
        best((x) => !DOUBLED[doubling].includes(x.look1)) ||
        best(() => true);
      if (b) { used.add(b.play.id); out.push(b); }
    }
    out.sort((a, b) => b.score - a.score || a.order - b.order);

    // Spread it: the last three calls all went to Kylan or Brian first.
    const last = recent.slice(-3);
    const byId = (id) => playById(id) || plays.find((p) => p.id === id);
    if (last.length === 3 && last.every((id) => byId(id) && STARS.includes(look1Name(byId(id))))) {
      let idx = out.findIndex((x) => SPREAD.includes(x.look1));
      if (idx === -1) {
        const b = best((x) => SPREAD.includes(x.look1));
        if (b) { if (out.length >= 3) out.pop(); out.push(b); idx = out.length - 1; }
      }
      if (idx !== -1) {
        const [s] = out.splice(idx, 1);
        out.unshift(Object.assign({}, s, { spread: true }));
      }
    }
    return out;
  }

  // Situation's plays first (best score first), then the rest in list order.
  function showAll(situation, m, core, recent, player, plays) {
    plays = plays || PLAYS;
    const keep = (p) => (!core || p.core) && (!player || look1Name(p) === player);
    const mine = plays.filter((p) => p.situations.includes(situation) && keep(p))
      .map((p, i) => ({ play: p, score: score(p, m, recent), order: i }))
      .sort((a, b) => b.score - a.score || a.order - b.order)
      .map((x) => x.play);
    // The rest, grouped by who gets the first look, so one player's plays sit together.
    const who = ['Kylan', 'Brian', 'Justin', 'Jaydon', 'Alfonso'];
    const rest = plays.filter((p) => !p.situations.includes(situation) && keep(p))
      .map((p, i) => ({ p, i })).sort((a, b) => who.indexOf(look1Name(a.p)) - who.indexOf(look1Name(b.p)) || a.i - b.i)
      .map((x) => x.p);
    return { situation: mine, other: rest };
  }

  // ---- Text ----
  // self: the player whose job this is; their own defender reads "your defender" before matchups are set.
  function fillPlaceholders(text, m, self) {
    const g = guards(m);
    const own = { Kylan: 'onKylan', Brian: 'onBrian', Justin: 'onJustin', Jaydon: 'onJaydon', Alfonso: 'onAlfonso' }[self];
    // Before the matchups are set, name the job, not a guess.
    const vals = { spy: g.Alfonso || 'the spy', onKylan: g.Kylan || "Kylan's defender", onBrian: g.Brian || "Brian's defender",
      onAlfonso: g.Alfonso || "Alfonso's defender", onJustin: g.Justin || "Justin's defender", onJaydon: g.Jaydon || "Jaydon's defender" };
    return text.replace(/\{(\w+)\}/g, (all, k, at) => {
      if (!(k in vals)) return all;
      let v = k === own && !g[self] ? 'your defender' : vals[k];
      // "Kylan runs past Kylan's defender" reads badly: once the player is named, say "the defender"
      const who = / defender$/.test(v) && v.split("'")[0];
      if (who && who !== 'your' && new RegExp(`\\b${who}\\b`).test(text.slice(0, at))) v = 'the defender';
      return /(^|[.?!]\s*)$/.test(text.slice(0, at)) ? v.charAt(0).toUpperCase() + v.slice(1) : v;
    });
  }
  function swapSides(text) {
    const map = { left: 'right', right: 'left' };
    return text.replace(/\b(left|right)\b/gi, (w) => {
      const r = map[w.toLowerCase()];
      if (w === w.toUpperCase()) return r.toUpperCase();
      if (w[0] === w[0].toUpperCase()) return r[0].toUpperCase() + r.slice(1);
      return r;
    });
  }

  // ---- Geometry ----
  // Stop a path where it first crosses the back line.
  function clipPath(pts, maxY) {
    const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      if (b[1] <= maxY) { out.push(b); continue; }
      if (a[1] < maxY) {
        const t = (maxY - a[1]) / (b[1] - a[1]);
        out.push([a[0] + t * (b[0] - a[0]), maxY]);
      }
      break;
    }
    return out;
  }

  // Everything the screen needs for one play, with names, flip and clipping applied.
  function preparePlay(play, m, opts) {
    opts = opts || {};
    const flip = !!opts.flipped;
    // a play tagged only for goal line or red zone always shows its end zone, even from Show all
    const only = (id) => play.situations.length === 1 && play.situations[0] === id;
    const goal = opts.situation === 'goal' || only('goal');
    const red = !goal && (opts.situation === 'redzone' || only('redzone'));
    // Where the end zone is drawn: goal line plays show its back line; red zone plays show both lines.
    const endZone = goal ? { back: CONFIG.goalBackLine }
      : red ? { goalLine: CONFIG.redZoneGoalLine, back: CONFIG.redZoneGoalLine + CONFIG.endZoneDepth } : null;
    const fx = (p) => [flip ? -p[0] : p[0], p[1]];
    const text = (t, self) => { const f = fillPlaceholders(t, m, self); return flip ? swapSides(f) : f; };
    const lookOf = {};
    play.reads.forEach((r, i) => { lookOf[r.role] = i + 1; });
    const starts = startsFor(play);
    const receivers = rolesOf(play).map((role) => {
      let pts = [starts[role]].concat(play.routes[role]).map(fx);
      if (endZone) pts = clipPath(pts, endZone.back);
      return {
        role, name: CONFIG.names[role], color: role, look: lookOf[role] || 0,
        hot: play.hot === role, points: pts, job: text(play.jobs[role], CONFIG.names[role]),
        fake: role === 'T' ? play.fakeBlock : 0,
      };
    }).sort((a, b) => a.points[0][0] - b.points[0][0]);
    return {
      id: play.id, name: flip ? swapSides(play.name) : play.name, tip: text(play.tip),
      formation: (flip ? swapSides : String)((CONFIG.formations[play.formation || 'base'] || CONFIG.formations.base).label),
      qb: { name: CONFIG.books[bookOf(play)].qb, at: fx(CONFIG.books[bookOf(play)].qbAt || CONFIG.starts.QB) }, book: bookOf(play), receivers, goal, endZone, flipped: flip,
    };
  }

  // ---- Drawing (SVG string) ----
  const COLORS = { X: '#6cb4ff', S: '#ffa64d', Z: '#c9a3ff', T: '#2ee6c0', A: '#ff8fb1' }; // fallbacks for standalone SVG
  const U = 10; // svg units per yard
  const sx = (x) => x * U, sy = (y) => -y * U;
  const r1 = (n) => Math.round(n * 10) / 10;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // distance from point to segment
  function segDist(px, py, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const L = dx * dx + dy * dy;
    let t = L ? ((px - a[0]) * dx + (py - a[1]) * dy) / L : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (a[0] + t * dx), py - (a[1] + t * dy));
  }

  function renderPlaySVG(prepared, opts) {
    opts = opts || {};
    const mini = !!opts.mini;
    const k = opts.big && !mini ? 1.3 : 1;   // bigger labels and lines when drawn small on short phones
    const P = prepared;
    const yU = P.goal ? 17 : U;           // stretch depth on goal line plays so they fill the space
    const sy = (y) => -y * yU;
    const layout = [];
    const maxY = Math.max(P.endZone ? P.endZone.back : 0, ...P.receivers.flatMap((r) => r.points.map((p) => p[1])));
    const left = -160, w = 320;
    const top = Math.round(sy(maxY) - (mini ? 30 : 44));
    // Name labels go under each player; one that would collide drops lower.
    // Names stay normal size even in big mode (big mode enlarges the numbers and BLITZ).
    const kn = 1;
    const nameSpots = [];
    let bottom = Math.round(sy(P.qb.at[1]) + (mini ? 12 : 34 * kn));
    if (!mini) {
      const qx = sx(P.qb.at[0]), qy = sy(P.qb.at[1]);
      const taken = [[qx - 40 * kn, qy + 27 * kn - 16 * kn, 80 * kn, 18 * kn], [qx - 11, qy - 11, 22, 22]];
      for (const r of P.receivers) taken.push([sx(r.points[0][0]) - 11, sy(r.points[0][1]) - 11, 22, 22]);
      const hit = (a, b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
      // route lines, so a name beside a player never sits on someone's route
      const lines = [];
      for (const r of P.receivers) for (let i = 1; i < r.points.length; i++) lines.push([sx(r.points[i - 1][0]), sy(r.points[i - 1][1]), sx(r.points[i][0]), sy(r.points[i][1])]);
      const onLine = (b) => lines.some(([x1, y1, x2, y2]) => {
        for (let t = 0; t <= 1; t += 0.05) {
          const px = x1 + (x2 - x1) * t, py = y1 + (y2 - y1) * t;
          if (px > b[0] - 4 && px < b[0] + b[2] + 4 && py > b[1] - 4 && py < b[1] + b[3] + 4) return true;
        }
        return false;
      });
      for (const r of P.receivers) {
        const nw = r.name.length * 9 * kn + 4, h = 18 * kn;
        const y = sy(r.points[0][1]), dotX = sx(r.points[0][0]);
        const out = dotX >= 0 ? 1 : -1;
        const inside = (cx) => cx - nw / 2 >= left + 2 && cx + nw / 2 <= left + w - 2;
        // Under the dot first; then beside it (outer side, inner side); only then lower down.
        const cands = [[0, 26], [out * (nw / 2 + 16), 6 * kn], [-out * (nw / 2 + 16), 6 * kn], [0, 46], [-out * 20, 46], [out * 20, 46], [0, 66], [0, 86]];
        let spot = null;
        for (const [dx, dy] of cands) {
          const cx = dx ? dotX + dx : Math.max(left + nw / 2 + 2, Math.min(left + w - nw / 2 - 2, dotX)); // keep inside the drawing
          if (dx && !inside(cx)) continue;
          const ty = y + dy * (dx ? 1 : kn), rect = [cx - nw / 2, ty - h + 3, nw, h];
          // a name beside a dot must still read as that player's, not a neighbour's
          const near = (d) => Math.hypot(cx - sx(d.points[0][0]), ty - 6 * kn - sy(d.points[0][1]));
          if (dx && P.receivers.some((o) => o !== r && near(o) < near(r))) continue;
          if (!taken.some((t) => hit(t, rect)) && !onLine(rect)) { spot = { r, x: cx, ty, rect }; break; }
        }
        // Crowded (five receivers): rather than stack names, let a name touch a route line.
        if (!spot) for (const [dx, dy] of cands) {
          const cx = dx ? dotX + dx : Math.max(left + nw / 2 + 2, Math.min(left + w - nw / 2 - 2, dotX));
          if (dx && !inside(cx)) continue;
          const ty = y + dy * (dx ? 1 : kn), rect = [cx - nw / 2, ty - h + 3, nw, h];
          const near = (d) => Math.hypot(cx - sx(d.points[0][0]), ty - 6 * kn - sy(d.points[0][1]));
          if (dx && P.receivers.some((o) => o !== r && near(o) < near(r))) continue;
          if (!taken.some((t) => hit(t, rect))) { spot = { r, x: cx, ty, rect }; break; }
        }
        const x = Math.max(left + nw / 2 + 2, Math.min(left + w - nw / 2 - 2, dotX));
        if (!spot) spot = { r, x, ty: y + 26 * kn, rect: [x - nw / 2, y + 26 * kn - h + 3, nw, h] };
        taken.push(spot.rect);
        nameSpots.push(spot);
        bottom = Math.max(bottom, Math.round(spot.ty + 8));
      }
    }
    const h = bottom - top;
    const col = (role) => `var(--c${role}, ${COLORS[role]})`;
    const ink = 'var(--ink, #fff)', bg = 'var(--field, #10261a)', grid = 'var(--grid, #3d5c48)', yard = 'var(--yard, #b9c9bf)';
    const blitz = 'var(--blitz, #ff7070)';
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${left} ${top} ${w} ${h}" role="img" aria-label="${esc(P.name)} route drawing" class="play-svg${mini ? ' mini' : ''}" preserveAspectRatio="xMidYMid meet">`;

    // Things labels should stay clear of: [segment a, segment b, half width]
    const obs = [];
    const addRect = (x, y, rw, rh) => {
      const c = [[x, y], [x + rw, y], [x + rw, y + rh], [x, y + rh]];
      for (let i = 0; i < 4; i++) obs.push([c[i], c[(i + 1) % 4], 0]);
      obs.push([[x, y + rh / 2], [x + rw, y + rh / 2], rh / 2]);
    };
    const addCircle = (x, y, rad) => obs.push([[x, y], [x, y], rad]);
    // (each obstacle's bounding box gives a quick lower bound, so far ones are skipped)
    let boxes = [];
    const clearAt = (x, y, bound) => { // bound: the caller only needs answers below it
      if (boxes.length !== obs.length) boxes = obs.map(([a, b, hw]) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]), a, b, hw]);
      let m = bound === undefined ? Infinity : bound;
      for (const [x0, y0, x1, y1, a, b, hw] of boxes) {
        if (Math.max(x0 - x, x - x1, y0 - y, y - y1) - hw >= m) continue;
        m = Math.min(m, segDist(x, y, a, b) - hw);
      }
      return m;
    };
    const inView = (x, y, pad) => x - pad >= left && x + pad <= left + w && y - pad >= top && y + pad <= -4;
    const clearCircle = (x, y, rad) => {
      if (!inView(x, y, rad + 1)) return -Infinity;
      let m = clearAt(x, y) - rad;
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; m = clearAt(x + rad * Math.cos(a), y + rad * Math.sin(a), m); }
      return m;
    };
    const clearRect = (x, y, rw, rh, stop) => { // stop: give up once clearance is known to be below it
      if (x < left || x + rw > left + w || y < top || y + rh > -4) return -Infinity;
      let m = Infinity;
      // sample every 3 units or less, finer than any route line, so no line slips between samples
      const nx = Math.max(2, Math.ceil(rw / 3)), ny = Math.max(2, Math.ceil(rh / 3));
      for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) { m = clearAt(x + rw * i / nx, y + rh * j / ny, m); if (m < stop) return m; }
      return m;
    };
    // best = clearest, then closest to its anchor
    const pick = (cands, score) => {
      let best = null, bs = -Infinity, bc = 0;
      // any spot with real clearance: take the nearest; otherwise the clearest
      // (scored nearest first, so the search stops at the first clear spot)
      const idx = cands.map((c, i) => i).sort((a, b) => (cands[a][2] || 0) - (cands[b][2] || 0) || a - b);
      let bi = Infinity;
      for (const i of idx) {
        const cl = score(cands[i], Math.min(4, bs)); // a spot below both can neither win nor be clearest
        if (cl >= 4) return [cands[i], cl];
        if (cl > bs || (cl === bs && i < bi)) { bs = cl; best = cands[i]; bc = cl; bi = i; }
      }
      return [best, bc];
    };

    // yard lines (numbers are placed after the routes, on whichever edge is clear)
    const yardYs = [];
    for (const y of [5, 10, 15, 20, 25]) {
      if (sy(y) < top + 8) continue;
      s += `<line x1="-150" x2="150" y1="${sy(y)}" y2="${sy(y)}" style="stroke:${grid}" stroke-width="${mini ? 1.5 : 1.2}"/>`;
      if (!mini) yardYs.push(y);
    }
    if (P.endZone) {
      const b = sy(P.endZone.back);
      s += `<line x1="-150" x2="150" y1="${b}" y2="${b}" style="stroke:${ink}" stroke-width="4" stroke-dasharray="12 7"/>`;
      if (P.endZone.goalLine != null) {
        const g = sy(P.endZone.goalLine);
        s += `<line x1="-155" x2="155" y1="${g}" y2="${g}" style="stroke:${ink}" stroke-width="5"/>`;
      }
    }
    s += `<line x1="-155" x2="155" y1="0" y2="0" style="stroke:${ink}" stroke-width="3"/>`;
    obs.push([[-155, 0], [155, 0], 2]);
    if (P.endZone) obs.push([[-150, sy(P.endZone.back)], [150, sy(P.endZone.back)], 3]);
    if (P.endZone && P.endZone.goalLine != null) obs.push([[-155, sy(P.endZone.goalLine)], [155, sy(P.endZone.goalLine)], 2.5]);

    // Routes: thin lines on a background-coloured casing ("halo"), so a crossing reads as one line
    // passing over another. The first look is a little thicker and carries the "1" badge.
    // Arrowheads and the fake-block bar go on top of every line, so no route buries another's end.
    const SW = mini ? { one: 8, other: 5, halo: 2.5 } : { one: 5.5, other: 3.5, halo: 2 };
    const order = P.receivers.slice().sort((a, b) => (a.look === 1) - (b.look === 1));
    const marks = [], heads = [], segsOf = {};
    for (const r of order) {
      const sw = (r.look === 1 ? SW.one : SW.other) * k, halo = SW.halo * k;
      const pts = r.points.map((p) => [sx(p[0]), sy(p[1])]);
      const n = pts.length;
      const [ax, ay] = pts[n - 2], [bx, by] = pts[n - 1];
      const len = Math.hypot(bx - ax, by - ay) || 1;
      const ux = (bx - ax) / len, uy = (by - ay) / len;
      const head = Math.min(sw * 2 + (mini ? 10 : 9), Math.max(10, len * 0.75)); // short last legs get a smaller head
      const tail = pts.slice(0, -1).concat([[bx - ux * head * 0.6, by - uy * head * 0.6]]);
      const line = tail.map((p) => r1(p[0]) + ',' + r1(p[1])).join(' ');
      s += `<polyline class="halo" points="${line}" fill="none" style="stroke:${bg}" stroke-width="${r1(sw + 2 * halo)}" stroke-linejoin="round" stroke-linecap="round"/>`;
      s += `<polyline points="${line}" fill="none" style="stroke:${col(r.color)}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"/>`;
      const px = -uy, py = ux, hw = head * 0.5;
      const tri = [[bx, by], [bx - ux * head + px * hw, by - uy * head + py * hw], [bx - ux * head - px * hw, by - uy * head - py * hw]];
      heads.push(`<polygon points="${tri.map((p) => r1(p[0]) + ',' + r1(p[1])).join(' ')}" stroke-linejoin="round" paint-order="stroke" style="fill:${col(r.color)};stroke:${bg}" stroke-width="${r1(halo * 2)}"/>`);
      segsOf[r.role] = [];
      for (let i = 1; i < n; i++) { obs.push([pts[i - 1], pts[i], sw / 2 + halo + 0.5]); segsOf[r.role].push([pts[i - 1], pts[i], sw / 2 + halo]); }
      obs.push([tri[1], tri[2], 2], [tri[0], tri[1], 1.5], [tri[0], tri[2], 1.5]);
      segsOf[r.role].push([tri[1], tri[2], 1], [tri[0], tri[1], 1], [tri[0], tri[2], 1]);
      if (r.look) marks.push({ r, bx, by, ux, uy });
    }
    // fake block bar in front of Jaydon: the spot just ahead of him that stays clearest of other routes
    const T = P.receivers.find((r) => r.role === 'T');
    if (T && T.fake) {
      const [tx, ty] = [sx(T.points[0][0]), sy(T.points[0][1])];
      const bh = (mini ? 8 : 6), others = Object.keys(segsOf).filter((q) => q !== 'T').flatMap((q) => segsOf[q]);
      const barClear = (x, y, bw) => {
        let m = Infinity;
        for (let i = 0; i <= 8; i++) for (const yy of [y, y + bh]) for (const [a, b, hw] of others) m = Math.min(m, segDist(x + bw * i / 8, yy, a, b) - hw);
        return m;
      };
      let best = null;
      for (const bw of [44, 36, 30, 24]) for (const d of [20, 17, 23, 15, 26, 13, 30]) {
        if (best && best.cl >= 2) break;
        const c = { x: tx - bw / 2, y: ty - d, bw, cl: barClear(tx - bw / 2, ty - d, bw) };
        if (!best || c.cl > best.cl) best = c;
      }
      s += `<rect x="${r1(best.x)}" y="${r1(best.y)}" width="${best.bw}" height="${bh}" rx="2" paint-order="stroke" style="fill:${col('T')};stroke:${bg}" stroke-width="3"/>`;
      addRect(best.x, best.y, best.bw, bh);
    }
    s += heads.join('');
    // start dots
    for (const r of P.receivers) {
      const [x, y] = [sx(r.points[0][0]), sy(r.points[0][1])];
      s += `<circle cx="${x}" cy="${y}" r="${mini ? 9 : 8 * k}" style="fill:${col(r.color)}"/>`;
      addCircle(x, y, 9);
    }
    for (const n of nameSpots) addRect(...n.rect);
    s += `<circle cx="${sx(P.qb.at[0])}" cy="${sy(P.qb.at[1])}" r="${mini ? 10 : 9}" style="fill:${ink}"/>`;

    // look numbers, placed where they are clearest of routes.
    // The blitz throw's number carries BLITZ in one pill, so the two never separate.
    const R = mini ? 22 : 16 * k, BW = 58 * k, PAD = 3.5 * k;
    marks.sort((a, b) => a.r.look - b.r.look);
    for (const m of marks) {
      const { r, bx, by, ux, uy } = m;
      const pill = r.hot && !mini;
      const cands = [[bx + ux * (R + 6), by + uy * (R + 6), R + 6]];
      for (const d of [R + 6, R + 9, R + 12, R + 16, R + 20, R + 25, R + 30, R + 36, R + 42, R + 49, R + 56, R + 64, R + 72, R + 90]) for (let k = 0; k < 48; k++) {
        const a = k * Math.PI / 24;
        cands.push([bx + d * Math.cos(a), by + d * Math.sin(a), d]);
      }
      let cx, cy, cl, side = 1;
      if (pill) {
        // side 1: BLITZ to the right of the number; -1: to the left
        const pc = [];
        for (const c of cands) pc.push([c[0], c[1], c[2], 1], [c[0], c[1], c[2], -1]);
        // the number sits inside the pill with a margin, so the border never touches it
        // (inside the pill the number is drawn a little smaller, so the border never touches it)
        const box = (c) => (c[3] === 1 ? [c[0] - R, c[1] - R, 2 * R + BW, 2 * R] : [c[0] - R - BW, c[1] - R, 2 * R + BW, 2 * R]);
        let best;
        [best, cl] = pick(pc, (c, stop) => clearRect(...box(c), stop));
        [cx, cy, , side] = best;
        const [x, y, w2, h2] = box(best);
        addRect(x - 2, y - 2, w2 + 4, h2 + 4);
        s += `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w2)}" height="${r1(h2)}" rx="${R}" style="fill:${bg};stroke:${blitz}" stroke-width="2.5"/>`;
        s += `<text x="${r1(side === 1 ? cx + R + BW / 2 - PAD / 2 : cx - R - BW / 2 + PAD / 2)}" y="${r1(cy + 6 * k)}" font-size="${16 * k}" font-weight="800" text-anchor="middle" letter-spacing="0.5" style="fill:${blitz}">BLITZ</text>`;
      } else {
        let best;
        [best, cl] = pick(cands, (c) => clearCircle(c[0], c[1], R));
        [cx, cy] = best;
        addCircle(cx, cy, R + 2);
      }
      layout.push({ kind: 'look' + r.look + (pill ? '+blitz' : ''), clear: cl });
      // far from its own route? draw a thin leader back to the arrowhead
      const far = Math.hypot(cx - bx, cy - by);
      if (far > R + 32) {
        const k = (far - R - 3) / far;
        s += `<line x1="${r1(bx)}" y1="${r1(by)}" x2="${r1(bx + (cx - bx) * k)}" y2="${r1(by + (cy - by) * k)}" style="stroke:${col(r.color)}" stroke-width="3" stroke-dasharray="5 4" stroke-linecap="round"/>`;
      }
      const rb = pill ? R - PAD : R;
      s += `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(rb)}" style="fill:${col(r.color)};stroke:${bg}" stroke-width="2.5"/>`;
      s += `<text x="${r1(cx)}" y="${r1(cy + rb * 0.38)}" font-size="${r1(rb * 1.15)}" font-weight="800" text-anchor="middle" style="fill:${bg}">${r.look}</text>`;
    }
    // a blitz throw that is not one of the three looks gets a plain label near its route end,
    // placed like the numbers: the nearest spot clear of routes and labels
    const hr = !mini && P.receivers.find((r) => r.hot && !r.look);
    if (hr) {
      const e = hr.points[hr.points.length - 1], ex = sx(e[0]), ey = sy(e[1]);
      const LW = 56, LH = 18, cands = [];
      for (const d of [14, 20, 28, 38, 50, 64]) for (let q = 0; q < 16; q++) {
        const a = -Math.PI / 2 + q * Math.PI / 8;
        cands.push([ex + d * Math.cos(a) - LW / 2, ey + d * Math.sin(a) - LH / 2, d]);
      }
      const [[x, y], cl] = pick(cands, (c, stop) => clearRect(c[0], c[1], LW, LH, stop));
      layout.push({ kind: 'blitz', clear: cl });
      addRect(x, y, LW, LH);
      s += `<text x="${r1(x + LW / 2)}" y="${r1(y + 15)}" font-size="16" font-weight="800" text-anchor="middle" paint-order="stroke" style="fill:${blitz};stroke:${bg}" stroke-width="4">BLITZ</text>`;
    }
    // yard numbers: left edge, or right edge if a route covers the left, or skipped
    for (const y of yardYs) {
      const yw = 20 * k, yh = 14 * k, ty = sy(y) - 3;
      const spots = [[-158, 'start'], [158, 'end']];
      for (const [x, anchor] of spots) {
        const bx = anchor === 'start' ? x : x - yw;
        if (clearRect(bx, ty - yh, yw, yh) >= 1) {
          s += `<text x="${x}" y="${ty}" font-size="${15 * k}" font-weight="700" text-anchor="${anchor}" style="fill:${yard}">${y}</text>`;
          addRect(bx, ty - yh, yw, yh);
          break;
        }
      }
    }
    if (!mini) {
      // end zone labels, wherever they are clearest
      const lineLabel = (yy, texts, kind) => {
        // try each wording, longest first, and use the first that fits clear of routes and labels
        let best = null;
        for (const text of texts) {
          const ly = sy(yy), LW = text.length * 9 + 6, LH = 16;
          const cands = [[148 - LW, ly - LH - 4], [-136, ly - LH - 4], [148 - LW, ly + 4], [-136, ly + 4], [-LW / 2, ly - LH - 4]];
          for (let x0 = -148; x0 + LW <= 148; x0 += 12) cands.push([x0, ly - LH - 4], [x0, ly + 4]);
          const [[x, y], cl] = pick(cands, (c, stop) => clearRect(c[0], c[1], LW, LH, stop));
          if (!best || cl > best.cl) best = { x, y, cl, LW, LH, text };
          if (cl >= 0) break;
        }
        const { x, y, cl, LW, LH, text } = best;
        layout.push({ kind, clear: cl });
        addRect(x, y, LW, LH);
        s += `<text x="${r1(x + LW / 2)}" y="${r1(y + 13)}" font-size="14" font-weight="800" text-anchor="middle" paint-order="stroke" style="fill:${ink};stroke:${bg}" stroke-width="4">${text}</text>`;
      };
      if (P.endZone) lineLabel(P.endZone.back, ['BACK OF END ZONE', 'END ZONE'], 'backline');
      if (P.endZone && P.endZone.goalLine != null) lineLabel(P.endZone.goalLine, ['GOAL LINE', 'GOAL'], 'goalline');
      // names under each player
      for (const { r, x, ty } of nameSpots) {
        s += `<text x="${r1(x)}" y="${r1(ty)}" font-size="${18 * kn}" font-weight="600" text-anchor="middle" paint-order="stroke" style="fill:${col(r.color)};stroke:${bg}" stroke-width="4">${esc(r.name)}</text>`;
      }
      s += `<text x="${sx(P.qb.at[0])}" y="${sy(P.qb.at[1]) + 27 * kn}" font-size="${17 * kn}" font-weight="600" text-anchor="middle" style="fill:${ink}">${esc(P.qb.name)}</text>`;
    }
    // big labels that would sit on a route, or a name pushed away from its player: fall back to normal size
    const farName = nameSpots.some(({ r, x, ty }) => Math.hypot(x - sx(r.points[0][0]), ty - 6 * kn - sy(r.points[0][1])) > 60);
    if (k > 1 && !opts.noFallback && (farName || layout.some((l) => l.clear < 0))) return renderPlaySVG(prepared, Object.assign({}, opts, { big: false }));
    renderPlaySVG.layout = layout; // label clearances, for tests
    renderPlaySVG.names = nameSpots.map(({ r, x, ty }) => ({ name: r.name, x, y: ty - 6 * kn, dotX: sx(r.points[0][0]), dotY: sy(r.points[0][1]) })); // for tests
    return s + '</svg>';
  }

  return {
    CONFIG, TYPES, FIT, EDGE, PLAYS, LUCAS_PLAYS, BOOKS, bookOf, rolesOf, playById,
    spyOf, guards, setMatchup, validMatchups,
    readValue, score, suggest, showAll, look1Name, startsFor,
    DEFENDERS, NOT_SET, NONE, isSet, freeDefenders, fillPlaceholders, swapSides, clipPath, preparePlay, renderPlaySVG,
  };
});
