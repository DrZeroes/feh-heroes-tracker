import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  wikiDate, etaMonth, parseUpcoming, parsePast, parseJpHeader, median, keepConsistent, fetchRoadmap, fileUrl, API,
} from './fandom.mjs';

const UPCOMING = `intro
{| class="wikitable"
|-<onlyinclude>
{{EtaEventNA
|event = Christmas 2024{{!}}Christmas 2026
|eta = December 2026
|image = Christmas2024.png
}}
|-
{{EtaEventNA
|event = Space Phantasmoon
|eta = December 2026
|image = Indra%27s_Great_Trials.png
}}
|-
{{EtaEventNA
|event = #{{!}}FGO Thanksgiving Special 2027
|eta = November 2027
|image = Thanksgiving2017.png
}}
|-
{{EtaEventNA
|event = Name{{!}}DisplayName
|eta = Month 2027
|image = BannerImageName.png
}}
|}`;
const PAST_2026 = `{{PastEvent
|event=Mystery House Crafters (US)
|image=MysteryHouseCraftersUS.png
|start=November 13
|end=December 3
}}
{{PastEvent
|event=FGO Thanksgiving Special 2026 (US)
|start=November 20
|end=November 26
}}
{{PastEvent
|event=Ordeal Call III Clear Support Campaign (US)
|start=July 29
}}
{{PastEvent
|event=Interlude Campaign 21 (US)
|start=November 20
}}`;
const header = (start, end) => `{{EventHeaderJP
|image=x.png
|start=${start}
|end=${end}
|pagename=X
}}
rest`;

test('wikiDate / etaMonth', () => {
  assert.equal(wikiDate('December 11, 2024 18:00'), '2024-12-11');
  assert.equal(wikiDate('January 3, 2025 23:59'), '2025-01-03');
  assert.equal(wikiDate('soon'), null);
  assert.equal(etaMonth('December 2026'), '2026-12');
  assert.equal(etaMonth('Month 2027'), null);
});

test('parseUpcoming : nom affiché, mois, image décodée ; « # » et ligne modèle ignorés', () => {
  assert.deepEqual(parseUpcoming(UPCOMING), [
    { page: 'Christmas 2024', name: 'Christmas 2026', eta: '2026-12', image: 'Christmas2024.png' },
    { page: 'Space Phantasmoon', name: 'Space Phantasmoon', eta: '2026-12', image: "Indra's_Great_Trials.png" },
  ]);
});

test('parsePast : page JP sans « (US) », date NA de début', () => {
  assert.deepEqual(parsePast(PAST_2026, 2026), [
    { page: 'Mystery House Crafters', naStart: '2026-11-13' },
    { page: 'FGO Thanksgiving Special 2026', naStart: '2026-11-20' },
    { page: 'Ordeal Call III Clear Support Campaign', naStart: '2026-07-29' },
    { page: 'Interlude Campaign 21', naStart: '2026-11-20' },
  ]);
});

test('parseJpHeader : fin vide → displayend ou début', () => {
  assert.deepEqual(parseJpHeader(header('December 11, 2024 18:00', 'December 24, 2024 23:59')), { startJP: '2024-12-11', endJP: '2024-12-24' });
  assert.deepEqual(parseJpHeader('{{EventHeaderJP\n|start=February 1, 2025 18:00\n|end=|displayend = March 31, 2025 12:59\n}}'), { startJP: '2025-02-01', endJP: '2025-02-01' });
  assert.equal(parseJpHeader('<noinclude>pas d\'en-tête'), null);
});

test('median / keepConsistent', () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([1, 2, 3, 4]), 3);
  assert.equal(median([]), null);
  const a = [{ lag: 720 }, { lag: 730 }, { lag: 515 }, { lag: 725 }];
  assert.deepEqual(keepConsistent(a).map((x) => x.lag), [720, 730, 725]);
});

test('fileUrl', () => {
  assert.equal(fileUrl("Indra's Great Trials.png"), "https://fategrandorder.fandom.com/wiki/Special:FilePath/Indra's_Great_Trials.png");
});

test('fetchRoadmap : événements avec dates JP, ancres NA réelles, décalage médian', async () => {
  const contents = {
    'Christmas 2024': header('December 11, 2024 18:00', 'December 24, 2024 23:59'),
    'Space Phantasmoon': header('December 25, 2024 0:00', 'January 3, 2025 23:59'),
    'Mystery House Crafters': header('November 13, 2024 18:00', 'December 4, 2024 12:59'),
    'Ordeal Call III Clear Support Campaign': header('March 1, 2025 18:00', 'April 1, 2025 12:59'),
    'Interlude Campaign 21': header('November 27, 2024 18:00', 'December 11, 2024 12:59'),
  };
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    const q = new URL(url).searchParams;
    assert.ok(url.startsWith(API));
    let body;
    if (q.get('action') === 'parse') {
      const page = q.get('page');
      if (page === 'Event_List_(US)/Upcoming_Events') body = { parse: { wikitext: UPCOMING } };
      else if (page === 'Event_List_(US)/2026_Events') body = { parse: { wikitext: PAST_2026 } };
      else body = { error: { code: 'missingtitle' } };
    } else {
      const titles = q.get('titles').split('|');
      body = { query: { pages: titles.map((t) => (contents[t] ? { title: t, revisions: [{ slots: { main: { content: contents[t] } } }] } : { title: t, missing: true })) } };
    }
    return { ok: true, status: 200, json: async () => body };
  };
  const r = await fetchRoadmap({ fetchImpl, now: new Date('2026-12-02T00:00:00Z') });
  assert.deepEqual(r.events.map((e) => [e.name, e.eta, e.startJP, e.endJP]), [
    ['Christmas 2026', '2026-12', '2024-12-11', '2024-12-24'],
    ['Space Phantasmoon', '2026-12', '2024-12-25', '2025-01-03'],
  ]);
  assert.equal(r.events[0].image, 'https://fategrandorder.fandom.com/wiki/Special:FilePath/Christmas2024.png');
  // Mystery House 730 j, Interlude 723 j, Ordeal Call 515 j (aberrant, écarté) ; Thanksgiving sans page JP.
  assert.deepEqual(r.anchors.map((a) => [a.page, a.lag]), [['Mystery House Crafters', 730], ['Interlude Campaign 21', 723]]);
  assert.equal(r.lagDays, 727);
  assert.ok(calls.length <= 5, 'une requête par liste + un lot de pages');
});
