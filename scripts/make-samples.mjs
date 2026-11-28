// Generates sample PDF + DOCX files used by the mock "Scripts" feed.
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { Document, Packer, Paragraph, HeadingLevel, TextRun } from 'docx';
import fs from 'node:fs';

const out = 'public/samples';
fs.mkdirSync(out, { recursive: true });

async function makePdf(file, title, pages) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.HelveticaBold);
  const body = await pdf.embedFont(StandardFonts.Helvetica);
  pages.forEach((text, i) => {
    const p = pdf.addPage([595, 842]);
    p.drawRectangle({ x: 0, y: 742, width: 595, height: 100, color: rgb(0.05, 0.16, 0.36) });
    p.drawText(title, { x: 40, y: 785, size: 24, font, color: rgb(0.98, 0.74, 0.1) });
    p.drawText(`Page ${i + 1}`, { x: 40, y: 700, size: 14, font, color: rgb(0.1, 0.3, 0.8) });
    text.split('\n').forEach((line, j) =>
      p.drawText(line, { x: 40, y: 660 - j * 24, size: 14, font: body, color: rgb(0.15, 0.15, 0.2) }),
    );
  });
  fs.writeFileSync(`${out}/${file}`, await pdf.save());
}

await makePdf('script-forest.pdf', 'The Forest Stream', [
  'SCENE 1 - EXT. FOREST - DAWN\nMist hangs between the trees.\nA stream whispers over stones.',
  'SCENE 2 - EXT. RIVERBANK - MORNING\nAMARA kneels at the water\nand listens.',
  'SCENE 3 - EXT. CLEARING - NOON\nLight breaks through the canopy.\nShe smiles. FADE OUT.',
]);
await makePdf('script-city.pdf', 'Lagos After Dark', [
  'SCENE 1 - EXT. MARKET - NIGHT\nLanterns glow over the stalls.',
  'SCENE 2 - INT. RADIO BOOTH - NIGHT\nKOFI leans into the microphone.\n"Good evening, Africa."',
  'SCENE 3 - EXT. ROOFTOP - LATE\nThe city hums below.',
  'SCENE 4 - INT. BOOTH - DAWN\nSignal off. Silence. THE END.',
]);

const h = (t) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(t)] });
const p = (t) => new Paragraph({ children: [new TextRun(t)] });
const doc = new Document({
  sections: [
    { children: [h('Creative Ideas Pitch'), p('Creative ideas happen when we give ourselves space to explore.')] },
    { children: [h('Audience'), p('Young creators across the continent who want a calmer, more inspired internet.')] },
    { children: [h('Format'), p('Short videos, pictures and scripts, shared in one home.')] },
  ],
});
fs.writeFileSync(`${out}/pitch.docx`, await Packer.toBuffer(doc));
console.log('Samples written to', out);
