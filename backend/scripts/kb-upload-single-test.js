/**
 * Test KB Upload - Single File
 * Carica un singolo PDF per testare il workflow n8n
 */

const fs = require('fs');
const path = require('path');
const axios = require('axios');
const crypto = require('crypto');
const FormData = require('form-data');

// Configurazione
const KB_PDF_FOLDER = process.env.KB_PDF_FOLDER || './data/kb_pdfs';
const N8N_WEBHOOK = process.env.N8N_KB_VECTORIZATION_WEBHOOK_URL || "http://localhost:5678/webhook/vectorize-kb";
const METADATA_FILE = path.join(__dirname, '../config/kb_metadata.json');

// Funzione per calcolare hash di un file
function calculateFileHash(filePath) {
  const fileBuffer = fs.readFileSync(filePath);
  const hashSum = crypto.createHash('sha256');
  hashSum.update(fileBuffer);
  return hashSum.digest('hex');
}

async function uploadSingleFile() {
  console.log('\n╔════════════════════════════════════════════════════════╗');
  console.log('║  KB Single File Upload Test                            ║');
  console.log('╚════════════════════════════════════════════════════════╝\n');

  // Caricare metadati
  let kbMetadata;
  try {
    kbMetadata = require(METADATA_FILE);
  } catch (error) {
    console.error(`❌ Cannot load metadata file: ${METADATA_FILE}`);
    return;
  }

  // Prendere il primo file
  const fileMeta = kbMetadata.kb_files_metadata[0];
  const filePath = path.join(KB_PDF_FOLDER, fileMeta.filename);

  console.log(`📄 Testing with: ${fileMeta.filename}`);
  console.log(`🔗 Webhook URL: ${N8N_WEBHOOK}\n`);

  // Verificare che il file esista
  if (!fs.existsSync(filePath)) {
    console.error(`❌ File not found: ${filePath}`);
    return;
  }

  // Calcolare hash
  const fileHash = calculateFileHash(filePath);
  const fileSize = fs.statSync(filePath).size;
  const fileSizeMB = (fileSize / (1024 * 1024)).toFixed(2);

  console.log(`📊 File details:`);
  console.log(`   Size: ${fileSizeMB} MB`);
  console.log(`   Category: ${fileMeta.category}`);
  console.log(`   Subcategory: ${fileMeta.subcategory}`);
  console.log(`   Language: ${fileMeta.language}\n`);

  try {
    // Preparare i dati per n8n
    console.log(`🚀 Preparing multipart payload...`);
    
    // Creare FormData con il file e i metadati
    const uploadForm = new FormData();
    uploadForm.append('file', fs.createReadStream(filePath), fileMeta.filename);
    uploadForm.append('filename', fileMeta.filename);
    uploadForm.append('fileHash', fileHash);
    uploadForm.append('category', fileMeta.category);
    uploadForm.append('subcategory', fileMeta.subcategory);
    uploadForm.append('language', fileMeta.language);
    uploadForm.append('topics', JSON.stringify(fileMeta.topics));
    uploadForm.append('applies_to', JSON.stringify(fileMeta.applies_to));
    uploadForm.append('description', fileMeta.description);

    console.log(`📤 Sending file to n8n webhook...`);
    console.log(`   URL: ${N8N_WEBHOOK}`);
    console.log(`   Method: POST`);
    
    const startTime = Date.now();
    
    const response = await axios.post(N8N_WEBHOOK, uploadForm, {
      timeout: 120000, // 2 minuti
      headers: uploadForm.getHeaders(),
    });

    const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);
    
    console.log(`\n✅ Success! Response received in ${elapsed}s`);
    console.log(`   Status: ${response.status}`);
    console.log(`   Response data:`, response.data);

    console.log(`\n📝 Next steps:`);
    console.log(`   1. Check n8n dashboard: http://localhost:5678`);
    console.log(`   2. Look for recent execution logs`);
    console.log(`   3. Check MongoDB collection 'kb_vectors' for new documents`);

  } catch (error) {
    console.error(`\n❌ Error:`);
    console.error(`   Message: ${error.message}`);
    if (error.response) {
      console.error(`   Status: ${error.response.status}`);
      console.error(`   Data:`, error.response.data);
    }
  }

  console.log('\n');
}

// Eseguire lo script
uploadSingleFile().catch(error => {
  console.error('❌ Fatal error:', error);
  process.exit(1);
});
