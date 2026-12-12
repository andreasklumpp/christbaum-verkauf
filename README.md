# Glühwein-Kasse

Einfache Kassen-WebApp für den Stand: große Tasten, Gutscheine (Getränk frei, Pfand trotzdem), Pfandrückgabe, Rückgeld-Rechner und eine gemeinsame Tagesübersicht über alle iPhones.

- **Offline-fähig:** Die App wird per Service Worker auf dem Gerät gespeichert. Buchungen ohne Netz landen lokal und werden automatisch hochgeladen, sobald wieder Empfang da ist.
- **Geteilt:** Alle Verkäufe gehen in Firebase Firestore. Jeder Verkauf ist ein eigener Eintrag, also keine Konflikte zwischen den Kassen.
- **Sync-Punkt** neben dem Kassennamen: grün = synchron, gelb = Buchungen warten auf Upload, rot = offline, grau = Firebase nicht eingerichtet (nur lokal).

## Einrichtung (ca. 15 Minuten)

### 1. Firebase-Projekt
1. <https://console.firebase.google.com> → **Projekt hinzufügen** (Google Analytics kann aus bleiben).
2. Links **Build → Firestore Database → Datenbank erstellen**, Standort `europe-west3` (Frankfurt), **Testmodus** wählen.
3. Unter **Regeln** folgendes einfügen und veröffentlichen:
   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /{document=**} {
         allow read, write: if request.time < timestamp.date(2027, 1, 31);
       }
     }
   }
   ```
   (Offen für alle bis Ende Januar – danach ist die Datenbank automatisch gesperrt.)
4. **Projekteinstellungen (Zahnrad) → Allgemein → Deine Apps → Web (`</>`)**, App registrieren (Hosting nicht nötig) und den `firebaseConfig`-Block kopieren.
5. Die Werte in [`firebase-config.js`](firebase-config.js) eintragen und committen. Die Werte sind nicht geheim.

### 2. GitHub Pages
Repo → **Settings → Pages → Source: Deploy from a branch → `main` / `(root)`** → Save. Nach ca. 1 Minute läuft die App unter `https://<user>.github.io/<repo>/`.

### 3. Auf jedem iPhone
1. Link in **Safari** öffnen (mit Netz!), kurz warten, bis alles geladen ist.
2. Teilen → **Zum Home-Bildschirm**.
3. App vom Home-Bildschirm öffnen, oben auf den Kassennamen tippen und einen eindeutigen Namen vergeben (z. B. „Kasse 1“).

Ab dann startet die App auch ohne Netz.

## Bedienung
- Tippen = +1, Minus-Taste auf der Kachel = −1
- **Gutschein Glühwein/Punsch:** Getränk 0 €, Pfand wird berechnet
- **Pfand zurück:** −Pfand pro Tasse; wenn die Summe negativ ist, zeigt die App „Auszahlen an Kunde“
- **Kassieren:** gegebenes Geld antippen (+5, +10, … oder „Passend“) → Rückgeld wird angezeigt
- **Einstellungen:** Pfand-Betrag und welche Artikel Pfand haben (gilt für alle Kassen), Name der Kasse
- **Tagesübersicht:** Verkäufe aller Kassen von heute, Bargeld je Kasse, Pfand-Saldo; letzter Verkauf der eigenen Kasse kann storniert werden

## Änderungen
Preise und Artikel stehen oben in `app.js` (`ITEMS`). Nach Änderungen in `sw.js` die `VERSION` hochzählen, damit die iPhones die neue Version laden (die App holt Updates beim nächsten Öffnen mit Netz, angezeigt wird sie ab dem übernächsten Start).
