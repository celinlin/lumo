// Generates a realistic (fictional) CV PDF used by the end-to-end journey.
import { chromium } from './pw.mjs';
const html = `<html><body style="font-family:Arial;font-size:11pt;padding:30px">
<h1>Léa Martin</h1><p>Chargée de projet digital</p><p>lea.martin@example.com · 06 12 34 56 78 · Lyon · linkedin.com/in/lea-martin-demo</p>
<h2>Profil</h2><p>Chargée de projet digital depuis 2021, je coordonne des refontes de sites et d'applications avec les équipes produit, design et data.</p>
<h2>Expérience</h2>
<p><b>Chargée de projet digital — Groupe Altitude</b>, Lyon · 03/2022 – aujourd'hui</p>
<ul><li>Pilotage de la refonte de l'espace client avec une équipe de 7 personnes</li><li>Mise en place des rituels Scrum et du suivi Jira</li><li>Suivi des indicateurs de conversion avec SQL et Looker</li></ul>
<p><b>Assistante chef de projet — Agence Pixel</b>, Lyon · 09/2020 – 02/2022</p>
<ul><li>Coordination de 12 projets web pour des clients retail</li><li>Rédaction des cahiers des charges</li></ul>
<h2>Formation</h2><p>Master Management de projets numériques — IAE Lyon · 2018 – 2020</p>
<h2>Compétences</h2><p>Gestion de projet, Scrum, Jira, SQL, Looker, Excel, Figma, Communication</p>
<h2>Langues</h2><p>Français (langue maternelle), Anglais (C1)</p></body></html>`;
const b = await chromium.launch(); const p = await b.newPage(); await p.setContent(html);
await p.pdf({ path: 'e2e/cv-lea.pdf', format: 'A4' }); await b.close(); console.log('cv ok');
