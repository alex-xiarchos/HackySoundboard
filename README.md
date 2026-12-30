# Hacky's Soundboard

Ένα τρισδιάστατο soundboard για τον browser. Πατάς κουμπί, παίζει ήχος. Αυτό.

<p align="center">
  <img src="docs/desktop.jpg" alt="Το soundboard σε desktop, με πατημένο το πλήκτρο Vine Boom" width="70%">
  <img src="docs/mobile.jpg" alt="Το soundboard σε κινητό" width="24%">
</p>

> ⚠️ Περιέχει ελληνικό βρισίδι. Χαμήλωσε την ένταση πριν το ανοίξεις στο γραφείο.

## Τι κάνει

- Τα πλήκτρα βυθίζονται όταν τα πατάς, φωτίζονται όσο παίζει ο ήχος και κουνάνε τα λαμπάκια έντασης.
- Οι ήχοι φορτώνουν από πριν και παίζουν ο ένας πάνω στον άλλον, όσο γρήγορα κι αν βαράς.
- Παίζει με ποντίκι, πληκτρολόγιο (`Tab` και `Enter` ή `Space`) και πολλά δάχτυλα μαζί.
- Η διάταξη προσαρμόζεται μόνη της σε υπολογιστή, tablet και κινητό.
- Αν ο browser δεν υποστηρίζει WebGL, εμφανίζονται απλά κουμπιά που δουλεύουν κανονικά.

## Τρέξ' το

Θέλει μόνο [Node.js](https://nodejs.org) 18.18 ή νεότερο. Δεν χρειάζεται `npm install`.

```bash
git clone https://github.com/alex-xiarchos/HackySoundboard.git
cd HackySoundboard
npm run dev
```

Άνοιξε το <http://127.0.0.1:5173>.

Για να το δοκιμάσεις από κινητό στο ίδιο Wi-Fi:

```bash
HOST=0.0.0.0 npm run dev
```

και άνοιξε στο κινητό `http://<IP του υπολογιστή>:5173`. Έτσι το βλέπει όποιος είναι στο ίδιο δίκτυο, οπότε κλείσ' το όταν τελειώσεις.

## Πρόσθεσε ήχο

1. Βάλε το MP3 στον φάκελο `public/sounds`.
2. Πρόσθεσε μια γραμμή στη λίστα `sounds`, στην αρχή του [`src/main.js`](src/main.js):

```js
{ label: 'Νέος ήχος', url: './public/sounds/NEOS.mp3', icon: 'burst', accent: '#2cb9f5' },
```

| Πεδίο | Τι είναι |
| --- | --- |
| `label` | Το κείμενο του πλήκτρου. Γίνεται κεφαλαία και χωράει μόνο του. |
| `url` | Η διαδρομή του MP3. |
| `icon` | `flame`, `burst`, `siren`, `hand`, `megaphone`, `angry` ή `swear`. Νέα εικονίδια μπαίνουν στο [`src/icons.js`](src/icons.js). |
| `accent` | Το χρώμα του πλήκτρου. |
| `wide` | Προαιρετικό. Με `true` το πλήκτρο γίνεται διπλό, για τις μεγάλες ατάκες. |

Η διάταξη ξαναϋπολογίζεται μόνη της.

## Ανέβασέ το

```bash
npm run build
```

Ο φάκελος `dist` είναι ένα έτοιμο στατικό site και ανεβαίνει σε οποιοδήποτε static hosting.

## Πού είναι τι

| Αρχείο | Ρόλος |
| --- | --- |
| `src/main.js` | Η λίστα των ήχων, η αναπαραγωγή και τα κουμπιά |
| `src/deck.js` | Η τρισδιάστατη συσκευή: μοντέλο, φώτα, κίνηση |
| `src/icons.js` | Τα εικονίδια των πλήκτρων |
| `src/index.css` | Το φόντο και τα απλά κουμπιά χωρίς WebGL |
| `server.js` | Ο τοπικός server |
| `tests/audio.html` | Έλεγχος ήχου. Άνοιξέ τον στο `/tests/audio.html` όσο τρέχει ο server. |

Για lint: `npm install` και μετά `npm run lint`.

## Άδειες τρίτων

- [three.js](https://threejs.org): [MIT](public/vendor/three/LICENSE)
- [Sofia Sans](https://github.com/lettersoup/Sofia-Sans): [SIL Open Font License 1.1](public/fonts/OFL.txt)
