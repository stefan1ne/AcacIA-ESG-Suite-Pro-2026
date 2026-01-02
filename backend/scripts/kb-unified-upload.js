/**
 * Knowledge Base Unified Upload Script
 * 
 * Carica i 12 PDF della Knowledge Base (senza divisione per categoria)
 * Ogni PDF riceve metadati che permettono ai workflow n8n di filtrarli correttamente
 * 
 * Uso: node backend/scripts/kb-unified-upload.js
 */

const fs = require('fs');
const path = require('path');
const axios = require('axios');
const crypto = require('crypto');
const FormData = require('form-data');

// Configurazione
const KB_PDF_FOLDER = process.env.KB_PDF_FOLDER || path.join(__dirname, '../../data/kb_pdfs');
const N8N_WEBHOOK = process.env.N8N_KB_VECTORIZATION_WEBHOOK_URL || "http://n8n:5678/webhook/vectorize-kb";
const TIKA_URL = process.env.TIKA_URL || "http://tika:9998";
const METADATA_FILE = path.join(__dirname, '../config/kb_metadata.json');

// Funzione per calcolare hash di un file
function calculateFileHash(filePath) {
  const fileBuffer = fs.readFileSync(filePath);
  const hashSum = crypto.createHash('sha256');
  hashSum.update(fileBuffer);
  return hashSum.digest('hex');
}

// Funzione per aggiungere delay
function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Funzione per estrarre testo dal PDF usando Tika
async function extractTextFromPDF(filePath) {
  try {
    const fileBuffer = fs.readFileSync(filePath);
    
    // Tika accetta PUT su /tika con il buffer del file
    const response = await axios.put(`${TIKA_URL}/tika`, fileBuffer, {
      headers: {
        'Content-Type': 'application/pdf'
      },
      timeout: 120000, // 2 minuti per PDF grandi
    });

    // Tika ritorna HTML, dobbiamo estrarre il testo dal body
    const htmlContent = response.data;
    
    // Cercare il body tag e estrarre il contenuto
    const bodyMatch = htmlContent.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    let textContent = bodyMatch ? bodyMatch[1] : htmlContent;
    
    // Rimuovere tutti i tag HTML
    textContent = textContent
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&#\d+;/g, '')
      .replace(/\n\s*\n+/g, '\n')
      .replace(/\s+/g, ' ')
      .trim();

    return textContent || '';
  } catch (error) {
    console.log(`   ⚠️  Warning: Could not extract text from PDF using Tika. Error: ${error.message}`);
    return '';
  }
}

async function uploadKBFiles() {
  console.log('\n╔════════════════════════════════════════════════════════╗');
  console.log('║  Knowledge Base Unified Upload Script                 ║');
  console.log('╚════════════════════════════════════════════════════════╝\n');

  // Verificare che la cartella esista
  if (!fs.existsSync(KB_PDF_FOLDER)) {
    console.error(`❌ KB folder not found: ${KB_PDF_FOLDER}`);
    console.log(`📁 Create this folder and add your 12 PDF files there`);
    return;
  }

  // Caricare metadati
  let kbMetadata;
  try {
    kbMetadata = require(METADATA_FILE);
  } catch (error) {
    console.error(`❌ Cannot load metadata file: ${METADATA_FILE}`);
    console.log(`📋 Run this first to create metadata file:`);
    console.log(`   cp backend/config/kb_metadata.json.example backend/config/kb_metadata.json`);
    return;
  }

  const totalFiles = kbMetadata.kb_files_metadata.length;
  console.log(`📊 Total KB files to process: ${totalFiles}`);
  console.log(`📁 Source folder: ${KB_PDF_FOLDER}`);
  console.log(`🔗 n8n Webhook: ${N8N_WEBHOOK}\n`);

  let uploadedCount = 0;
  let skippedCount = 0;
  let errorCount = 0;
  let totalPages = 0;

  // Processare ogni file
  for (let i = 0; i < kbMetadata.kb_files_metadata.length; i++) {
    const fileMeta = kbMetadata.kb_files_metadata[i];
    const filePath = path.join(KB_PDF_FOLDER, fileMeta.filename);

    console.log(`\n[${i + 1}/${totalFiles}] Processing: ${fileMeta.filename}`);

    // Verificare che il file esista
    if (!fs.existsSync(filePath)) {
      console.log(`   ❌ File not found: ${filePath}`);
      skippedCount++;
      continue;
    }

    // Calcolare hash
    const fileHash = calculateFileHash(filePath);
    const fileSize = fs.statSync(filePath).size;
    const fileSizeMB = (fileSize / (1024 * 1024)).toFixed(2);

    console.log(`   📄 Size: ${fileSizeMB} MB`);
    console.log(`   🏷️  Category: ${fileMeta.category}`);
    console.log(`   📌 Subcategory: ${fileMeta.subcategory}`);
    console.log(`   💬 Language: ${fileMeta.language}`);
    console.log(`   🎯 Topics: ${fileMeta.topics.join(', ')}`);
    console.log(`   ✓ Applies to: ${fileMeta.applies_to.join(', ')}`);

    try {
      // Preparare i dati per n8n
      console.log(`   📦 Extracting text from PDF using Tika...`);
      
      // Estrarre il testo dal PDF PRIMA di mandarlo a n8n
      const fileContent = await extractTextFromPDF(filePath);
      
      if (!fileContent || fileContent.trim().length === 0) {
        throw new Error('PDF extraction returned empty content');
      }
      
      console.log(`   ✓ Text extracted: ${fileContent.length} characters`);
      console.log(`   📋 Preparing payload...`);
      
      // Creare FormData con il testo estratto e i metadati
      const uploadForm = new FormData();
      uploadForm.append('fileContent', fileContent); // ✅ Testo già estratto
      uploadForm.append('filename', fileMeta.filename);
      uploadForm.append('fileHash', fileHash);
      uploadForm.append('category', fileMeta.category);
      uploadForm.append('subcategory', fileMeta.subcategory);
      uploadForm.append('language', fileMeta.language);
      uploadForm.append('topics', JSON.stringify(fileMeta.topics));
      uploadForm.append('applies_to', JSON.stringify(fileMeta.applies_to));
      uploadForm.append('description', fileMeta.description);

      console.log(`   🚀 Sending to n8n webhook...`);
      
      const response = await axios.post(N8N_WEBHOOK, uploadForm, {
        timeout: 300000, // 5 minuti per upload (embedding + MongoDB insert)
        headers: uploadForm.getHeaders(),
      });

      // Log della response per debug
      if (response.status !== 200) {
        console.log(`   ⚠️  Response status: ${response.status}`);
        console.log(`   📋 Response data:`, JSON.stringify(response.data).substring(0, 200));
      }

      uploadedCount++;
      
      // Se la response contiene info sui chunk
      const chunkInfo = response.data?.chunks_count || '?';
      const estimatedPages = response.data?.estimated_pages || '?';
      
      console.log(`   ✅ Queued successfully`);
      console.log(`      Expected chunks: ~${chunkInfo}`);
      console.log(`      Estimated pages: ${estimatedPages}`);
      
      if (estimatedPages !== '?') {
        totalPages += estimatedPages;
      }

    } catch (error) {
      errorCount++;
      console.log(`   ❌ Error:`, error.response?.data?.error || error.message);
    }

    // Aggiungere delay tra i file per evitare di sovraccaricare n8n
    if (i < totalFiles - 1) {
      console.log(`   ⏳ Waiting 2 seconds before next file...`);
      await delay(2000);
    }
  }

  // Riepilogo finale
  console.log('\n╔════════════════════════════════════════════════════════╗');
  console.log('║  Upload Summary                                        ║');
  console.log('╚════════════════════════════════════════════════════════╝\n');

  console.log(`✅ Successfully queued: ${uploadedCount} files`);
  console.log(`⏭️  Skipped (not found): ${skippedCount} files`);
  console.log(`❌ Errors: ${errorCount} files`);
  console.log(`📊 Estimated total pages: ${totalPages}`);
  console.log(`📈 Estimated total chunks: ~${Math.round(totalPages / 1.5)}`);

  if (uploadedCount > 0) {
    console.log(`\n✨ All files queued! n8n is now processing them in the background.`);
    console.log(`\n📝 Suggested next steps:`);
    console.log(`   1. Monitor n8n execution: http://localhost:5678`);
    console.log(`   2. Check MongoDB for KB chunks:`);
    console.log(`      db.kb_vectors.count()`);
    console.log(`   3. Verify metadata:`);
    console.log(`      db.kb_vectors.findOne({'metadata.source_category': 'normativa'})`);
    console.log(`   4. Test filtering by compliance type:`);
    console.log(`      db.kb_vectors.find({'metadata.applies_to': 'esrs_mandatory'}).count()`);
  }

  if (errorCount > 0) {
    console.log(`\n⚠️  Some files had errors. Common issues:`);
    console.log(`   • n8n webhook not accessible - check N8N_KB_WEBHOOK_URL`);
    console.log(`   • Files not in KB_PDF_FOLDER - check KB_PDF_FOLDER env var`);
    console.log(`   • File format not supported - only PDF is supported`);
    console.log(`   • n8n webhook not configured - check n8n settings`);
  }

  console.log('\n');
}

// Eseguire lo script
uploadKBFiles().catch(error => {
  console.error('❌ Fatal error:', error);
  process.exit(1);
});
