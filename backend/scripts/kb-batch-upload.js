#!/usr/bin/env node

/**
 * Script per vettorizzare batch di documenti nella Knowledge Base
 * 
 * Usage:
 *   node kb-batch-upload.js /path/to/kb/folder
 * 
 * Struttura cartella KB raccomandata:
 * kb/
 *   ├── normativa/
 *   │   ├── ESRS_2024.pdf
 *   │   └── CSRD_Guidelines.pdf
 *   ├── best_practices/
 *   │   └── ISO_14001.pdf
 *   └── templates/
 *       └── Sustainability_Report_Template.pdf
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const axios = require('axios');

// Configurazione
const N8N_WEBHOOK_URL =
  process.env.N8N_KB_VECTORIZATION_WEBHOOK_URL ||  "http://localhost:5678/webhook/vectorize-kb-batch";

// Funzione per calcolare hash del file
function calculateFileHash(filePath) {
  const fileBuffer = fs.readFileSync(filePath);
  const hashSum = crypto.createHash('sha256');
  hashSum.update(fileBuffer);
  return hashSum.digest('hex');
}

// Funzione per inferire categoria dalla cartella
function inferCategory(filePath) {
  const parts = filePath.split(path.sep);
  if (parts.includes('normativa')) return 'normativa';
  if (parts.includes('best_practices')) return 'best_practices';
  if (parts.includes('templates')) return 'templates';
  return 'generale';
}

// Funzione per processare un singolo file
async function processFile(filePath) {
  const filename = path.basename(filePath);
  const fileHash = calculateFileHash(filePath);
  const category = inferCategory(filePath);
  
  console.log(`📄 Processing: ${filename}`);
  console.log(`   Hash: ${fileHash.substring(0, 16)}...`);
  console.log(`   Category: ${category}`);
  
  try {
    const response = await axios.post(N8N_WEBHOOK_URL, {
      filePath: filePath,
      filename: filename,
      fileHash: fileHash,
      category: category,
      topic: 'sustainability', // Puoi personalizzare
      language: 'IT',
      version: 1
    });
    
    if (response.data.success) {
      console.log(`   ✅ ${response.data.action === 'updated' ? 'Updated' : 'Created'} - ${response.data.chunks} chunks`);
    } else {
      console.log(`   ⚠️  ${response.data.message}`);
    }
  } catch (error) {
    console.error(`   ❌ Error: ${error.message}`);
  }
  
  console.log('');
}

// Funzione per scansionare ricorsivamente una cartella
async function processDirectory(dirPath) {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    
    if (entry.isDirectory()) {
      await processDirectory(fullPath);
    } else if (entry.isFile() && entry.name.endsWith('.pdf')) {
      await processFile(fullPath);
    }
  }
}

// Main
async function main() {
  const args = process.argv.slice(2);
  
  if (args.length === 0) {
    console.error('❌ Usage: node kb-batch-upload.js <kb-folder-path>');
    process.exit(1);
  }
  
  const kbPath = args[0];
  
  if (!fs.existsSync(kbPath)) {
    console.error(`❌ Path not found: ${kbPath}`);
    process.exit(1);
  }
  
  console.log('🚀 Starting KB Vectorization Batch Upload');
  console.log(`📁 Source: ${kbPath}`);
  console.log(`🔗 Webhook: ${N8N_WEBHOOK_URL}`);
  console.log('');
  
  await processDirectory(kbPath);
  
  console.log('✅ Batch upload completed!');
}

main().catch(console.error);
