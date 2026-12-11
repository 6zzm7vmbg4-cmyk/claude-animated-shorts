# "The Archive That Fell Into a Hole" (working title): script v2 (2026-12-11): question chain + suspense pacing
Format: ~60-70 s, one steady narrator (Kokoro bm_fable, en-gb, per-line speeds 1.0-1.38), our own characters and story. Respectful tone.

## Facts (with sources)
- 3 March 2009, 13:58: the Historical Archive of the City of Cologne (Severinstraße) and two neighbouring residential
  buildings collapse. (Stadt Köln, stadt-koeln.de/artikel/07168; Washington Times 3 Mar 2009)
- Next door: the Waidmarkt track-switching structure of the Nord-Süd Stadtbahn, a construction pit ~27-28 m deep.
  (beck-aktuell / evangelisch.de 6 Aug 2024 on LG Köln: "27 Meter tiefe Baugrube"; Kochi Univ. of Tech. paper SMS10-194: 28 m)
- Cause: a defect (Fehlstelle) in the eastern diaphragm wall (Schlitzwand) at 26-32 m depth; the court-appointed expert
  (Prof. Kempfert) found it the sole cause; the Landgericht found the wall was not built properly.
  (stadt-koeln.de press release 22077; stadt-koeln.de/artikel/07168; beck-aktuell 2024)
- Eyewitnesses reported water and ground material rushing into the pit some 10-15 minutes before the collapse.
  (Kochi Univ. of Tech. SMS10-194; ISSMGE paper C. Moormann)
- Workers heard cracking and warned the people in the archive; everyone inside got out. Two young men asleep in the
  neighbouring houses died: a baker's apprentice after his early shift and a 24-year-old design student.
  (Tagesspiegel/dpa 2009 "Zweiter Vermisster unter Trümmern des Kölner Stadtarchivs gefunden": the apprentice was 17,
  Khalil G. 24, both lived in the top floor of the neighbouring house; The Local 18 Jan 2018 "Trial starts over collapse of Cologne city archive that killed two"; WSWS Apr 2009; NBC News)
- Holdings: about 30 shelf kilometres, records back to 922 AD; largest municipal archive in Germany; ~90 % buried.
  (Stadt Köln brochure "Bergen, ordnen, restaurieren"; historyofinformation.com; stadt-koeln.de/artikel/07168)
- The records had survived the WWII bombing raids. (Maclean's: "Historic documents survived WWII bombing raids but [not]
  the building project next door")
- Recovery: documents dug out of the rubble and out of the groundwater in the pit; wet material frozen at -26 °C and
  vacuum freeze-dried; about 95 % recovered; 1,255,724 recovery units logged.
  (AIC 2014 poster "disaster recovery"; Conservation DistList 2009; Stadt Köln brochure; stadt-koeln.de)
- Restoration: city estimate 30-50 years with ~200 restorers. New archive building opened 3 Sept 2021.
  (stadt-koeln.de; e-architect)
- The contractor consortium (ARGE Los-Süd) agreed to pay the city 600 million euros. (stadt-koeln.de press release 22077; ENR)
- Criminal cases ended 2024 against fines paid to the archive's support association. (beck-aktuell 6 Aug 2024)

## Structure (question chain)
Hook question (how does 1,000 years of history vanish in seconds?) -> what could bring it down? -> do the walls hold all
the water back? -> what holds a building up when the ground is gone? -> why so fast (sandcastle)? -> and the records?
-> how much came back? -> who was to blame? -> the hook answered: it fell in seconds, putting it back takes decades.

## Voice
Kokoro bm_fable, en-gb (scripts/kokoro_voice.py). Each line starts with {speed, pause after}: hook ~1.18, escalation
1.3-1.38, reveals 1.0-1.05, 0.6-0.9 s beats before reveals; gentle 2:1 compression. Word timings re-spread inside
each sentence over the voiced frames only (scripts/kokoro_realign.py), then hand-checked against the speech segments.

## Script (English)
{1.24, 0.55} How does a thousand years of history vanish into a hole in seconds?
{1.32} This is Cologne's city archive: thirty kilometres of shelves.
{1.36, 0.3} What could bring it down?
{1.38} Next door: a railway pit, twenty-seven metres deep, its walls holding back the groundwater.
{1.3, 0.6} All of it?
{1.1} Not quite. One wall has a gap.
{1.42} Water squeezes through, carrying sand. From under the street. Then from under the archive.
{1.3, 0.75} So what holds a building up when the ground is gone?
{1.05, 0.4} Nothing.
{1.45} Workers hear cracking and shout. Everyone gets out.
{1.36, 0.5} At two minutes to two, the archive drops into the pit. Two houses go with it.
{1.1, 0.8} In those houses, two young men died.
{1.32, 0.25} Why so fast?
{1.38} Picture a sandcastle when the water drains out.
{1.1, 0.5} It doesn't lean. It just drops.
{1.32, 0.25} And the records?
{1.38, 0.4} They'd survived the bombs of World War Two. Not the building site next door.
{1.42} Cologne dug them out, even from the groundwater, and froze them at minus twenty-six degrees.
{1.32, 0.7} How much came back?
{1.05, 0.4} About ninety-five percent.
{1.36, 0.25} Who was to blame?
{1.38, 0.5} The court said: the badly built wall. The builders paid six hundred million euros.
{1.1} The archive fell in seconds. Putting it back, page by page, will take decades.
