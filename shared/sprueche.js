// Sprüche fürs Session-Ende. Platzhalter: {dauer}, {friend}, {pause}, {round}, {rounds}, {next}
// Wird von der App (Abschluss-Fenster) und von /api/tick (Push-Nachricht) benutzt.

export const SPRUECHE = {
  done: [
    'Geschafft. Vielleicht hast du jetzt eine Chance, die Klausur zu bestehen. An deiner Stelle würde ich trotzdem anfangen zu beten.',
    'Gut gemacht. Das war ein wichtiger Schritt. In die richtige Richtung vermutlich nicht, aber ein Schritt.',
    'Starke Session. Wenn du das jetzt noch 400-mal machst, reicht es eventuell für eine 3,7.',
    'Geschafft. Dein zukünftiges Ich ist dir dankbar. Es hat trotzdem keinen Job.',
    'Respekt. Du hast jetzt mehr gelernt als gestern. Die Messlatte lag allerdings auch im Keller.',
    'Session beendet. Das Wissen ist jetzt in deinem Kopf. Wie lange, wollen wir lieber nicht wissen.',
    'Sauber. Du bist der Prüfung einen Schritt näher. Sie dir allerdings auch.',
    'Geschafft. Das hat sich bestimmt gelohnt. Beweise dafür gibt es keine.',
    'Gut gemacht. Mit etwas Glück erinnerst du dich in der Klausur an genau diese {dauer}. Mit etwas mehr Glück an die richtigen.',
    '{dauer} durchgezogen. Beeindruckend. Also für deine Verhältnisse.',
    'Geschafft. Deine Gehirnzellen haben das größtenteils überlebt. Die anderen hatten eh nichts drauf.',
    'Fertig. Die Klausur ist jetzt ein kleines bisschen weniger aussichtslos. Ein ganz kleines bisschen.',
    'Gut gemacht. Wenn das so weitergeht, bestehst du vielleicht. Es wird aber nicht so weitergehen.',
    'Geschafft. Statistisch hast du das meiste davon morgen wieder vergessen. Ebbinghaus lässt grüßen.',
    'Glückwunsch, {dauer} gelernt. Der Stoff reicht leider noch für ungefähr dein restliches Leben.',
    'Geschafft. Ich würde ja sagen, das zahlt sich aus. Aber ich lüge ungern.',
    'Stark. Damit bist du jetzt solides Mittelfeld. Unteres Mittelfeld.',
    'Fertig. Wenn du jetzt aufhörst, war es das. Wenn du weitermachst, war es wahrscheinlich auch das.',
    'Session beendet. Ein Wunder ist es noch nicht. Aber die Hoffnung stirbt ja bekanntlich zuletzt. Kurz nach dir.',
    'Geschafft. Wenn die Klausur nur aus diesem einen Thema besteht, siehst du richtig gut aus. Tut sie nicht.',
    'Gut gemacht. Das war mehr, als dein Notenspiegel dir zugetraut hätte. Viel mehr ist es trotzdem nicht.',
    'Geschafft. Die Bibliothek ist stolz auf dich. Die Klausur hat noch keine Meinung, aber sie hat Erfahrung.',
  ],
  doneFriendAhead: [
    'Stark. {friend} hat übrigens mehr gelernt. Aber du warst auch da, das zählt ja auch irgendwie.',
    'Geschafft. {friend} liegt trotzdem vorne. Aber Platz zwei ist ja auch ein Platz. Der erste Verlierer, aber ein Platz.',
  ],
  doneFriendBehind: [
    'Geschafft. Du hast heute mehr gelernt als {friend}. Sag es ihr ruhig. Freundschaften werden eh überschätzt.',
  ],
  stopped: [
    'Gestoppt. Okay. Dann fällst du halt durch. Ist ja dein Leben.',
    '{dauer}. Mutig, so in die Klausur zu gehen. Dumm, aber mutig.',
    'Abgebrochen. Na ja, durchfallen kann man ja auch mehrmals.',
    'Schon fertig? Die Klausur wird es auch schnell sein.',
    'Abbruch akzeptiert. Durchfallen auch, sobald es so weit ist.',
    '{dauer}. Deine Profs werden sich über die Wiederholungsprüfung freuen.',
    'Okay, Pause. Zum Glück gibt es ja auch Berufe ohne Abschluss.',
    'Gestoppt. Ich würde ja sagen „nächstes Mal mehr“, aber wir kennen uns.',
    'Wow. {dauer}. Deine Klausurnote hat gerade die Augen verdreht.',
    'Hast du die Klausur gerade mental schon abgeschrieben? Gute Entscheidung, spart Zeit.',
  ],
  stoppedFriend: [
    'Gespeichert. Ich hab es {friend} nicht erzählt. Noch nicht.',
  ],
  stoppedFriendLearning: [
    'Gespeichert. {friend} lernt übrigens immer noch.',
  ],
  roundDone: [
    'Runde {round} von {rounds} geschafft. {pause} Minuten Pause. Genieß sie, viel mehr Schönes kommt heute nicht.',
    'Runde {round} durch. Pause. Danach geht das Elend weiter.',
    'Pause. Du hast sie dir verdient. Rein rechnerisch eher nicht, aber egal.',
  ],
  breakOver: [
    'Pause vorbei. Die Prüfung ist in der Zwischenzeit leider nicht abgesagt worden.',
    'Zurück an die Arbeit. Das schlechte Gewissen hat die Pause schon für dich übernommen.',
    'Pause vorbei. Hast du gehofft, ich vergesse es? Ich vergesse nichts. Im Gegensatz zu dir.',
    'Pause vorbei. Die Klausur hat keine Pause gemacht.',
    'Runde {next} von {rounds}. Du hast es so gewollt.',
  ],
};

export const dauerText = (seconds) => {
  const m = Math.floor((seconds || 0) / 60);
  if (m < 90) return m === 1 ? '1 Minute' : `${m} Minuten`;
  const h = Math.floor(m / 60), r = m % 60;
  return `${h} ${h === 1 ? 'Stunde' : 'Stunden'}${r ? ` ${r} ${r === 1 ? 'Minute' : 'Minuten'}` : ''}`;
};

const fill = (s, ctx) => s.replace(/\{(\w+)\}/g, (_, k) => (ctx[k] ?? ''));

// avoid: Liste zuletzt benutzter Sprüche (werden übersprungen, solange es Alternativen gibt)
export const pickSpruch = (pool, ctx = {}, avoid = []) => {
  const fresh = pool.filter((s) => !avoid.includes(s));
  const list = fresh.length ? fresh : pool;
  const raw = list[Math.floor(Math.random() * list.length)];
  return { raw, text: fill(raw, ctx) };
};
