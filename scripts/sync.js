import 'dotenv/config';
import { v2 as cloudinary } from 'cloudinary';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { google } from 'googleapis';
import fs from 'fs';

// 1. Configuración de clientes
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

const auth = new google.auth.GoogleAuth({
  keyFile: './google-credentials.json', // El archivo de tu Service Account
  scopes: ['https://www.googleapis.com/auth/spreadsheets'],
});
const sheets = google.sheets({ version: 'v4', auth });
const SPREADSHEET_ID = process.env.GOOGLE_SHEET_ID;

// 2. Función para que Gemini extraiga datos
async function extractData(caption) {
  const prompt = `De este texto de Instagram: "${caption}", extrae:
  1. Un nombre comercial corto y elegante para el collar.
  2. Una etiqueta o categoría (ej: "Plata", "Piedras", "Minimal").
  Devuelve SOLO un JSON con este formato: {"nombre": "...", "tag": "..."}`;

  const result = await model.generateContent(prompt);
  return JSON.parse(result.response.text().trim().replace(/```json|```/g, ''));
}

// 3. Script Principal
async function sync() {
  try {
    const posts = JSON.parse(fs.readFileSync('./scripts/posts.json', 'utf8'));
    console.log(`🚀 Sincronizando ${posts.length} productos...`);

    for (const post of posts) {
      console.log(`\n📦 Procesando post ID: ${post.id}`);

      // A. Gemini
      const info = await extractData(post.caption);
      console.log(`✨ Gemini extrajo: ${info.nombre} (${info.tag})`);

      // B. Cloudinary
      const upload = await cloudinary.uploader.upload(post.media_url, {
        folder: 'mariabonita',
        public_id: `product_${post.id}`
      });
      console.log(`🖼️ Imagen subida: ${upload.secure_url}`);

      // C. Google Sheets
      const row = [post.id, info.nombre, info.tag, '25', upload.secure_url, '1'];
      await sheets.spreadsheets.values.append({
        spreadsheetId: SPREADSHEET_ID,
        range: 'Hoja1!A:F',
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [row] },
      });
      console.log(`✅ Fila añadida a Google Sheets.`);
    }

    console.log('\n✨ Sincronización completada con éxito.');
  } catch (error) {
    console.error('❌ Error en la sincronización:', error);
  }
}

sync();
