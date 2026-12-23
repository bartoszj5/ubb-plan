import test from 'node:test';
import assert from 'node:assert/strict';
import { parseICS, parseScheduleHTMLMeta, attachScheduleNotices, parseGroupTitle, parseNotices } from './parsers.js';

// Shape and content of the UBB English lesson and notice on 7 October 2026.
const html = `
<div id="course_2" class="coursediv"><img src="resize.png" />Ja, lek<br />
<a href="plan.php?type=10&id=112083">IlSz</a> <a href="plan.php?type=10&id=112079">BGó</a> <a href="plan.php?type=10&id=184466">MDo</a><br />
<a href="plan.php?type=20&id=6617">L152</a> <a href="plan.php?type=20&id=21142">L136A</a> <a href="plan.php?type=20&id=6571">B210</a><br />występowanie:<br />Stacjonarne</div>
<div id="course_13" class="coursediv"><img src="resize.png" /><img src="overshadow.png" />Przeniesienie zajęć z sali L152 07.10<br />
<a href="plan.php?type=10&id=112079">BGó</a><br /><a href="plan.php?type=20&id=6635">L325</a></div>`;

function icsEvent(summary, start = '20261007T143000Z', end = '20261007T160000Z') {
  return `BEGIN:VEVENT\r\nDTSTART:${start}\r\nDTEND:${end}\r\nSUMMARY:${summary}\r\nEND:VEVENT\r\n`;
}

const lesson = 'Ja lek IlSz BGó MDo L152 L136A B210';
const notice = 'Przeniesienie zajęć z sali L152 07.10  BGó L325';
const { entries } = parseScheduleHTMLMeta(html);

test('each teacher and room keeps its own plan destination', () => {
  const [event] = parseICS(icsEvent(lesson), entries);
  assert.deepEqual(event.teacherPlans, [
    { scheduleType: '10', id: '112083', name: 'IlSz' },
    { scheduleType: '10', id: '112079', name: 'BGó' },
    { scheduleType: '10', id: '184466', name: 'MDo' },
  ]);
  assert.deepEqual(event.roomPlans, [
    { scheduleType: '20', id: '6617', name: 'L152' },
    { scheduleType: '20', id: '21142', name: 'L136A' },
    { scheduleType: '20', id: '6571', name: 'B210' },
  ]);
  assert.equal(event.teacher, 'IlSz BGó MDo');
  assert.equal(event.room, 'L152 L136A B210');
});

test('spaces inside a teacher or room name do not create extra destinations', () => {
  const html = '<div id="course_1">Ja, lek<br /><a href="plan.php?type=10&id=112079">Jan Kowalski</a><br /><a href="plan.php?type=20&id=104980">nauczanie zdalne</a></div>';
  const [event] = parseICS(icsEvent('Ja lek Jan Kowalski nauczanie zdalne'), parseScheduleHTMLMeta(html).entries);
  assert.deepEqual(event.teacherPlans, [{ scheduleType: '10', id: '112079', name: 'Jan Kowalski' }]);
  assert.deepEqual(event.roomPlans, [{ scheduleType: '20', id: '104980', name: 'nauczanie zdalne' }]);
});

test('UBB notice preserves its full title, teacher and new room', () => {
  const [event] = parseICS(icsEvent(notice), entries);
  assert.equal(event.kind, 'notice');
  assert.equal(event.subject, 'Przeniesienie zajęć z sali L152 07.10');
  assert.equal(event.type, '');
  assert.equal(event.teacher, 'BGó');
  assert.equal(event.room, 'L325');
});

test('room change attaches to English only on the affected date', () => {
  const events = attachScheduleNotices(parseICS(
    icsEvent(lesson) + icsEvent(notice) + icsEvent(lesson, '20261014T143000Z', '20261014T160000Z'), entries,
  ));
  assert.equal(events.length, 2);
  assert.equal(events[0].teacher, 'IlSz BGó MDo');
  assert.equal(events[0].room, 'L152 L136A B210');
  assert.deepEqual(events[0].notices, [{ text: 'Przeniesienie zajęć z sali L152 07.10', teacher: 'BGó', room: 'L325' }]);
  assert.equal(events[1].notices, undefined);
});

test('unrelated and ambiguous overlapping lessons keep the notice visible separately', () => {
  const [annotation] = parseICS(icsEvent(notice), entries);
  const [english] = parseICS(icsEvent(lesson), entries);
  const unrelated = { ...english, teacher: 'Other' };
  assert.equal(attachScheduleNotices([unrelated, annotation]).length, 2);
  assert.equal(attachScheduleNotices([{ ...english }, { ...english }, annotation]).length, 3);
  assert.equal(attachScheduleNotices([annotation])[0].kind, 'notice');
});

test('touching but non-overlapping lessons do not receive a notice', () => {
  const events = attachScheduleNotices(parseICS(
    icsEvent(lesson, '20261007T130000Z', '20261007T143000Z') + icsEvent(notice), entries,
  ));
  assert.equal(events.length, 2);
  assert.equal(events[0].notices, undefined);
});

test('generic information without room links is still a notice', () => {
  const { entries: genericEntries } = parseScheduleHTMLMeta('<div id="course_1" class="coursediv">Zajęcia odwołane, konsultacje &amp; dyżur<br /><a href="plan.php?type=10&id=112079">BGó</a></div>');
  const [event] = parseICS(icsEvent('Zajęcia odwołane, konsultacje & dyżur  BGó '), genericEntries);
  assert.equal(event.kind, 'notice');
  assert.equal(event.subject, 'Zajęcia odwołane, konsultacje & dyżur');
  assert.equal(event.room, '');
});

test('teacher and room schedules preserve their group fields', () => {
  const teacherHTML = '<div id="course_1" class="coursediv">Ja, lek<br /><a href="plan.php?type=0&id=185657">Group</a><br /><a href="plan.php?type=20&id=6617">L152</a></div>';
  const roomHTML = '<div id="course_1" class="coursediv">Ja, lek<br /><a href="plan.php?type=10&id=112079">BGó</a><br /><a href="plan.php?type=0&id=185657">Group</a></div>';
  const [teacherEvent] = parseICS(icsEvent('Ja lek Group L152'), parseScheduleHTMLMeta(teacherHTML, '10').entries);
  const [roomEvent] = parseICS(icsEvent('Ja lek BGó Group'), parseScheduleHTMLMeta(roomHTML, '20').entries);
  assert.equal(teacherEvent.teacher, 'Group');
  assert.equal(teacherEvent.room, 'L152');
  assert.equal(roomEvent.teacher, 'BGó');
  assert.equal(roomEvent.room, 'Group');
  const groupPlan = { scheduleType: '0', id: '185657', name: 'Group' };
  assert.deepEqual(teacherEvent.groupPlans, [groupPlan]);
  assert.deepEqual(roomEvent.groupPlans, [groupPlan]);
});

test('aggregate group links retain their type and ID on teacher and room schedules', () => {
  const groupLink = '<a href="plan.php?type=2&amp;id=185624">Inf/S/Ist/7sem/SKiBS</a>';
  for (const scheduleType of ['10', '20']) {
    const links = scheduleType === '10'
      ? `${groupLink}<br /><a href="plan.php?type=20&id=100148">A304A</a>`
      : `<a href="plan.php?type=10&id=112215">ŁW</a><br />${groupLink}`;
    const html = `<div id="course_2" class="coursediv">SrWII, wyk<br />${links}</div>`;
    const summary = scheduleType === '10' ? 'SrWII wyk Inf/S/Ist/7sem/SKiBS A304A' : 'SrWII wyk ŁW Inf/S/Ist/7sem/SKiBS';
    const [event] = parseICS(icsEvent(summary), parseScheduleHTMLMeta(html, scheduleType).entries);
    assert.deepEqual(event.groupPlans, [{ scheduleType: '2', id: '185624', name: 'Inf/S/Ist/7sem/SKiBS' }]);
    assert.equal(event.teacher, scheduleType === '10' ? 'Inf/S/Ist/7sem/SKiBS' : 'ŁW');
    assert.equal(event.room, scheduleType === '10' ? 'A304A' : 'Inf/S/Ist/7sem/SKiBS');
  }
});

test('multiple groups keep separate destinations, including names with spaces', () => {
  const html = '<div id="course_1" class="coursediv">Io, wyk<br /><a href="plan.php?type=2&id=158490">Inf/S/Ist/5sem/IO</a> <a href="plan.php?type=0&id=185625">Grupa A &amp; B</a><br /><a href="plan.php?type=20&id=6622">L120</a></div>';
  const [event] = parseICS(icsEvent('Io wyk Inf/S/Ist/5sem/IO Grupa A & B L120'), parseScheduleHTMLMeta(html, '10').entries);
  assert.deepEqual(event.groupPlans, [
    { scheduleType: '2', id: '158490', name: 'Inf/S/Ist/5sem/IO' },
    { scheduleType: '0', id: '185625', name: 'Grupa A & B' },
  ]);
  assert.equal(event.teacher, 'Inf/S/Ist/5sem/IO Grupa A & B');
  assert.equal(event.room, 'L120');
});

test('ICS unfolds and decodes text without changing floating or UTC times', () => {
  const [event] = parseICS('BEGIN:VEVENT\r\nDTSTART:20261007T163000\r\nDTEND:20261007T180000\r\nSUMMARY:Ja lek BGó L152\r\nDESCRIPTION:Zmiana\\nSala L325\\,\r\n  wejście B\\; parter\r\nEND:VEVENT');
  assert.equal(event.start, '2026-10-07T16:30:00');
  assert.equal(event.description, 'Zmiana\nSala L325, wejście B; parter');
  assert.equal(parseICS(icsEvent(lesson))[0].start, '2026-10-07T14:30:00Z');
});

test('group titles keep the semester code that whole-semester breadcrumbs leave out', () => {
  const page = (crumbs, code) => `<div class=title style=" width: 765px;" >\r\n Grupy \\ ${crumbs} \r\n </div></div>`
    + `<div style="position: absolute;"><div class="title">\r\n Plan zajęć - ${code}, tydzień 09.11-15.11, rok 2026/2027</div>`;
  const base = 'Wydział Budowy Maszyn i Informatyki \\ Niestacjonarne Wieczorowe \\ Automatyka i robotyka NW';
  assert.deepEqual(parseGroupTitle(page(base, 'AiR/NW/1sem'), '2'), {
    name: 'AiR/NW/1sem',
    path: ['Wydział Budowy Maszyn i Informatyki', 'Niestacjonarne Wieczorowe', 'Automatyka i robotyka NW', 'AiR/NW/1sem'],
  });
  const group = parseGroupTitle(page(`${base} \\ AiR/NW/5sem \\ AiR/NW/5sem/1gr/a`, 'AiR/NW/5sem/1gr/a'), '0');
  assert.equal(group.name, 'AiR/NW/5sem/1gr/a');
  assert.equal(group.path.length, 5);
});

// Shape of plany.ubb.edu.pl/main.php in December 2026: headings without <b>, old notices commented out.
test('parseNotices reads plain-text headings and skips commented-out notices', () => {
  const notices = parseNotices(`
<br>Uwaga do planów dla studiów stacjonarnych
<br>Zgodnie z harmonogramem roku akademickiego:
<li>2.11.2026 r. wolne od zajęć dydaktycznych,</li>
<li>23.12.2026 - 06.01.2027 r. ferie zimowe;</li>

<br>Uwaga do planów dla studiów zaocznych:
<br>W semestrze zimowy występuje kilka zjazdów.
<li>23, 24, 25.10 - dodatkowy dla WZiT,</li>
<li>9, 10.01 - dodatkowy dla WBMiI (Inf., Cyb., ZiIP);</li>

<!-- ten tekst nie będzie wyświetlany
<br><b>Uwaga do planów dla studiów zaocznych:</b>
<li> 10, 11, 12.04 - dodatkowy dla WZiT,</li>
ten tekst nie będzie wyświetlany -->
<table><tr><td>Wydziały</td></tr></table>`);

  assert.deepEqual(notices, [
    {
      title: 'Uwaga do planów dla studiów stacjonarnych',
      description: 'Zgodnie z harmonogramem roku akademickiego',
      items: ['2.11.2026 r. wolne od zajęć dydaktycznych', '23.12.2026 - 06.01.2027 r. ferie zimowe'],
    },
    {
      title: 'Uwaga do planów dla studiów zaocznych',
      description: 'W semestrze zimowy występuje kilka zjazdów.',
      items: ['23, 24, 25.10 - dodatkowy dla WZiT', '9, 10.01 - dodatkowy dla WBMiI (Inf., Cyb., ZiIP)'],
    },
  ]);
});

test('parseNotices still reads bold headings and bold item prefixes', () => {
  const notices = parseNotices('<b>Uwaga do planów dla studiów stacjonarnych,</b> Dni wolne:<li><b>2.11</b> wolne,</li><br><br>');
  assert.deepEqual(notices, [{
    title: 'Uwaga do planów dla studiów stacjonarnych',
    description: 'Dni wolne',
    items: ['2.11 wolne'],
  }]);
});

// Teacher pages in December 2026 head with "Rozkład zajęć" instead of "Plan zajęć".
test('teacher titles read the full name from the Rozkład zajęć heading', () => {
  const page = '<div class=title style=" width: 765px;" >\r\n Nauczyciele \\ Jednostki Międzywydziałowe \\ S1 Studium Języków Obcych \r\n </div></div>'
    + '<div style="position: absolute;"><div class="title">\n Rozkład zajęć - mgr Beata Góralczyk-Rajewska, tydzień 21.12-27.12, rok 2026/2027\n </div>';
  assert.equal(parseGroupTitle(page, '10').name, 'mgr Beata Góralczyk-Rajewska');
});

// Shape of plan.php for an id UBB does not know, December 2026.
test('an unknown plan id has no title', () => {
  const page = '<div class="title">Grupy \\ </div> Rozkład zajęć - , tydzień 21.12-27.12, rok 2026/2027';
  assert.equal(parseGroupTitle(page, '0'), null);
});
