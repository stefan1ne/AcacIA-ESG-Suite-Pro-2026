const mongoose = require('mongoose');
const GapAnalysis = require('../models/gapAnalysis.model');
const Audit = require('../models/audit.model');
const PDFDocument = require('pdfkit');

// ===== HELPER FUNCTIONS FOR PDF STYLING =====

// Disegna un box colorato nel PDF
const drawColorBox = (doc, x, y, width, height, bgColor, borderColor, content) => {
  // Box di sfondo
  doc.rect(x, y, width, height).fillAndStroke(bgColor, borderColor);
  
  // Testo all'interno
  doc.fontSize(10).fillColor('#000000');
  doc.text(content, x + 8, y + 8, {
    width: width - 16,
    height: height - 16,
    align: 'center',
    valign: 'center'
  });
};

// Disegna statistiche in box colorati (2x2 grid)
const drawSummaryStatistics = (doc, summary) => {
  const startX = 50;
  const startY = doc.y;
  const boxWidth = 140;
  const boxHeight = 60;
  const spacing = 20;

  doc.fontSize(12).font('Helvetica-Bold').fillColor('#000000').text('Summary Statistics', startX, startY);
  doc.moveDown(0.5);

  const y = doc.y;
  let row = 0;
  let col = 0;

  // Compliance %
  if (summary.compliancePercentage !== undefined) {
    const x = startX + (col * (boxWidth + spacing));
    const boxY = y + (row * (boxHeight + spacing));
    
    doc.rect(x, boxY, boxWidth, boxHeight).fillAndStroke('#DBEAFE', '#3B82F6'); // Blue
    doc.fontSize(9).font('Helvetica-Bold').fillColor('#1E40AF').text('Compliance %', x + 5, boxY + 8, { width: boxWidth - 10 });
    doc.fontSize(18).font('Helvetica-Bold').fillColor('#1E40AF').text(`${summary.compliancePercentage}%`, x + 5, boxY + 25, { width: boxWidth - 10, align: 'center' });
    
    col++;
    if (col > 1) { col = 0; row++; }
  }

  // Total Gaps
  if (summary.totalGaps !== undefined) {
    const x = startX + (col * (boxWidth + spacing));
    const boxY = y + (row * (boxHeight + spacing));
    
    doc.rect(x, boxY, boxWidth, boxHeight).fillAndStroke('#FED7AA', '#F97316'); // Orange
    doc.fontSize(9).font('Helvetica-Bold').fillColor('#92400E').text('Total Gaps', x + 5, boxY + 8, { width: boxWidth - 10 });
    doc.fontSize(18).font('Helvetica-Bold').fillColor('#92400E').text(`${summary.totalGaps}`, x + 5, boxY + 25, { width: boxWidth - 10, align: 'center' });
    
    col++;
    if (col > 1) { col = 0; row++; }
  }

  // Critical Count
  if (summary.criticalCount !== undefined) {
    const x = startX + (col * (boxWidth + spacing));
    const boxY = y + (row * (boxHeight + spacing));
    
    doc.rect(x, boxY, boxWidth, boxHeight).fillAndStroke('#FECACA', '#DC2626'); // Red
    doc.fontSize(9).font('Helvetica-Bold').fillColor('#7F1D1D').text('Critical Gaps', x + 5, boxY + 8, { width: boxWidth - 10 });
    doc.fontSize(18).font('Helvetica-Bold').fillColor('#7F1D1D').text(`${summary.criticalCount}`, x + 5, boxY + 25, { width: boxWidth - 10, align: 'center' });
    
    col++;
    if (col > 1) { col = 0; row++; }
  }

  // Risk Level
  if (summary.overallRiskLevel) {
    const x = startX + (col * (boxWidth + spacing));
    const boxY = y + (row * (boxHeight + spacing));
    
    let bgColor = '#FEF08A'; // Default yellow
    let borderColor = '#EAB308';
    let textColor = '#713F12';
    
    if (summary.overallRiskLevel === 'critical') {
      bgColor = '#FECACA';
      borderColor = '#DC2626';
      textColor = '#7F1D1D';
    } else if (summary.overallRiskLevel === 'high') {
      bgColor = '#FED7AA';
      borderColor = '#F97316';
      textColor = '#92400E';
    } else if (summary.overallRiskLevel === 'medium') {
      bgColor = '#FEF08A';
      borderColor = '#EAB308';
      textColor = '#713F12';
    } else {
      bgColor = '#DCFCE7';
      borderColor = '#16A34A';
      textColor = '#15803D';
    }
    
    doc.rect(x, boxY, boxWidth, boxHeight).fillAndStroke(bgColor, borderColor);
    doc.fontSize(9).font('Helvetica-Bold').fillColor(textColor).text('Risk Level', x + 5, boxY + 8, { width: boxWidth - 10 });
    doc.fontSize(14).font('Helvetica-Bold').fillColor(textColor).text(summary.overallRiskLevel.toUpperCase(), x + 5, boxY + 25, { width: boxWidth - 10, align: 'center' });
  }

  doc.moveDown(4.5);
};

// Disegna un critical gap con box rosso
const drawCriticalGapBox = (doc, gap, index) => {
  const boxX = 50;
  const boxWidth = 500;
  const padding = 10;
  
  const startY = doc.y;
  
  // Salva la posizione Y prima di scrivere il titolo
  const titleY = startY + padding;
  
  // Scrivi il titolo in una posizione temporanea per calcolare l'altezza
  doc.fontSize(11).font('Helvetica-Bold').fillColor('#000000');
  const titleHeight = doc.heightOfString(`${index}. ${gap.title}`, { width: boxWidth - 2 * padding });
  
  // Descrizione
  let descHeight = 0;
  if (gap.description) {
    doc.fontSize(9).font('Helvetica').fillColor('#000000');
    descHeight = doc.heightOfString(gap.description, { width: boxWidth - 2 * padding - 10 });
  }
  
  // Calcola l'altezza dei dettagli
  let detailsHeight = 0;
  let detailCount = 0;
  
  if (gap.priority) detailCount++;
  if (gap.impact) detailCount++;
  if (gap.timeline) detailCount++;
  
  if (detailCount > 0) {
    detailsHeight = detailCount * 12;
  }
  
  // Altezza totale del box
  const totalHeight = padding + titleHeight + 8 + descHeight + 8 + detailsHeight + padding;
  
  // Disegna il box rosso di sfondo
  doc.rect(boxX, startY, boxWidth, totalHeight).fillAndStroke('#FECACA', '#DC2626');
  
  // Titolo
  doc.fontSize(11).font('Helvetica-Bold').fillColor('#7F1D1D').text(`${index}. ${gap.title}`, boxX + padding, titleY, { width: boxWidth - 2 * padding });
  
  // Descrizione
  if (gap.description) {
    doc.fontSize(9).font('Helvetica').fillColor('#5F2121').text(gap.description, boxX + padding + 10, doc.y + 5, { width: boxWidth - 2 * padding - 10 });
    doc.moveDown(0.2);
  } else {
    doc.moveDown(0.3);
  }
  
  // Dettagli aggiuntivi
  if (gap.priority) {
    doc.fontSize(8).fillColor('#7F1D1D').text(`Priority: ${gap.priority.toUpperCase()}`, boxX + padding + 10, doc.y, { width: boxWidth - 2 * padding - 10 });
  }
  
  if (gap.impact) {
    doc.fontSize(8).fillColor('#7F1D1D').text(`Impact: ${gap.impact}`, boxX + padding + 10, doc.y, { width: boxWidth - 2 * padding - 10 });
  }
  
  if (gap.timeline) {
    doc.fontSize(8).fillColor('#7F1D1D').text(`Timeline: ${gap.timeline}`, boxX + padding + 10, doc.y, { width: boxWidth - 2 * padding - 10 });
  }
  
  // Sposta alla fine del box
  doc.y = startY + totalHeight + 3;
  doc.moveDown(0.3);
};

// Disegna un priority badge
const getPriorityBadgeColor = (priority) => {
  switch(priority) {
    case 'critical': return { bg: '#FECACA', border: '#DC2626', text: '#7F1D1D' };
    case 'high': return { bg: '#FED7AA', border: '#F97316', text: '#92400E' };
    case 'medium': return { bg: '#FEF08A', border: '#EAB308', text: '#713F12' };
    default: return { bg: '#DCFCE7', border: '#16A34A', text: '#15803D' };
  }
};

const drawPriorityBadge = (doc, text, x, y) => {
  const colors = getPriorityBadgeColor(text);
  doc.rect(x, y, 70, 18).fillAndStroke(colors.bg, colors.border);
  doc.fontSize(8).font('Helvetica-Bold').fillColor(colors.text).text(text.toUpperCase(), x + 2, y + 4, { width: 66, align: 'center' });
};

// Crea una nuova GAP Analysis dalla richiesta n8n
exports.createGapAnalysis = async (req, res) => {
  try {
    const { 
      auditId, companyId, companyName, consultantId, consultantName, 
      content, title, sections, aiModel, kbSourcesUsed,
      // Campi aggiuntivi da n8n
      language, criticalGaps, timeline, summary, auditSummary, categories
    } = req.body;

    console.log('📥 createGapAnalysis received:');
    console.log('   - auditId:', auditId);
    console.log('   - companyId:', companyId);
    console.log('   - language:', language);
    console.log('   - criticalGaps:', criticalGaps?.length);
    console.log('   - sections:', sections?.length);

    // Validazione dei campi obbligatori
    if (!auditId || !companyId) {
      return res.status(400).json({ error: 'Missing required fields: auditId, companyId' });
    }

    // Converti content in stringa se necessario
    let contentStr = content;
    if (typeof content === 'object') {
      contentStr = JSON.stringify(content, null, 2);
    }
    if (!contentStr || typeof contentStr !== 'string') {
      return res.status(400).json({ error: 'Missing required field: content must be a string' });
    }

    // Converti sections in array se necessario
    let sectionsList = sections || [];
    if (typeof sections === 'string') {
      try {
        sectionsList = JSON.parse(sections);
      } catch (e) {
        sectionsList = [];
      }
    }

    // Converti criticalGaps in array se necessario
    let criticalGapsList = criticalGaps || [];
    if (typeof criticalGaps === 'string') {
      try {
        criticalGapsList = JSON.parse(criticalGaps);
      } catch (e) {
        criticalGapsList = [];
      }
    }

    const gapAnalysis = new GapAnalysis({
      auditId,
      companyId,
      companyName,
      consultantId,
      consultantName,
      language: language || 'it',
      title: title || `GAP Analysis - ${companyName || 'Report'}`,
      content: contentStr,
      sections: sectionsList,
      criticalGaps: criticalGapsList,
      timeline: timeline || {},
      summary: summary || {},
      auditSummary: auditSummary || '',
      categories: categories || [],
      generatedBy: 'ai',
      aiModel: aiModel || 'gpt-4-mini',
      status: 'generated',
      kbSourcesUsed: kbSourcesUsed || []
    });

    console.log('💾 Saving GAP Analysis with:');
    console.log('   - sections:', gapAnalysis.sections?.length);
    console.log('   - criticalGaps:', gapAnalysis.criticalGaps?.length);
    console.log('   - language:', gapAnalysis.language);

    await gapAnalysis.save();

    res.status(201).json({
      success: true,
      message: 'GAP Analysis created successfully',
      gapAnalysis
    });
  } catch (error) {
    console.error('Error creating GAP Analysis:', error);
    res.status(500).json({ error: error.message });
  }
};

// Ottieni tutte le GAP Analysis per un'azienda
exports.getGapAnalysisByCompany = async (req, res) => {
  try {
    const { companyId } = req.query;
    const { status } = req.query;

    console.log('🔍 getGapAnalysisByCompany - req.query:', req.query);
    console.log('🔍 getGapAnalysisByCompany - companyId:', companyId);

    if (!companyId) {
      console.log('❌ companyId is missing from query');
      return res.status(400).json({ error: 'companyId is required' });
    }

    // Converti companyId in ObjectId per MongoDB query
    const mongoose = require('mongoose');
    const objectId = new mongoose.Types.ObjectId(companyId);

    const query = { companyId: objectId };
    if (status) {
      query.status = status;
    }

    console.log('🔍 MongoDB query:', query);

    const gapAnalyses = await GapAnalysis.find(query)
      .sort({ createdAt: -1 })
      .populate('consultantId', 'name email')
      .lean(); // ✨ Usa .lean() per ritornare plain objects

    console.log('✅ Found', gapAnalyses.length, 'GAP Analyses for companyId:', companyId);
    
    // DEBUG: Log the first document's fields
    if (gapAnalyses.length > 0) {
      console.log('🔍 First GAP Analysis fields:', Object.keys(gapAnalyses[0]));
      console.log('   - sections:', gapAnalyses[0].sections?.length);
      console.log('   - criticalGaps:', gapAnalyses[0].criticalGaps?.length);
      console.log('   - categories:', gapAnalyses[0].categories?.length);
    }

    res.json(gapAnalyses);
  } catch (error) {
    console.error('Error fetching GAP Analyses:', error);
    res.status(500).json({ error: error.message });
  }
};

// Ottieni una GAP Analysis specifica
exports.getGapAnalysisById = async (req, res) => {
  try {
    const { id } = req.params;

    const gapAnalysis = await GapAnalysis.findById(id)
      .populate('consultantId', 'name email')
      .populate('auditId')
      .lean(); // ✨ Usa .lean() per ritornare plain object

    if (!gapAnalysis) {
      return res.status(404).json({ error: 'GAP Analysis not found' });
    }

    console.log('🔍 getGapAnalysisById - Found:', {
      id: gapAnalysis._id,
      sections: gapAnalysis.sections?.length,
      criticalGaps: gapAnalysis.criticalGaps?.length,
      categories: gapAnalysis.categories?.length
    });

    res.json(gapAnalysis);
  } catch (error) {
    console.error('Error fetching GAP Analysis:', error);
    res.status(500).json({ error: error.message });
  }
};

// Aggiorna una GAP Analysis (per modifiche manuali)
exports.updateGapAnalysis = async (req, res) => {
  try {
    const { id } = req.params;
    const { content, sections, criticalGaps, status, reviewComments } = req.body;

    console.log('📝 updateGapAnalysis - id:', id);
    console.log('   - content:', !!content);
    console.log('   - sections:', sections?.length);
    console.log('   - criticalGaps:', criticalGaps?.length);

    const gapAnalysis = await GapAnalysis.findById(id);
    if (!gapAnalysis) {
      return res.status(404).json({ error: 'GAP Analysis not found' });
    }

    if (content) gapAnalysis.content = content;
    if (sections) gapAnalysis.sections = sections;
    if (criticalGaps) gapAnalysis.criticalGaps = criticalGaps;
    if (status) gapAnalysis.status = status;
    if (reviewComments) gapAnalysis.reviewComments = reviewComments;

    gapAnalysis.updatedAt = new Date();

    await gapAnalysis.save();

    // Ritorna il documento salvato con .lean() per coerenza
    const updated = await GapAnalysis.findById(id)
      .populate('consultantId', 'name email')
      .lean();

    console.log('✅ GAP Analysis updated successfully');
    console.log('   - sections:', updated.sections?.length);
    console.log('   - criticalGaps:', updated.criticalGaps?.length);

    res.json(updated);
  } catch (error) {
    console.error('Error updating GAP Analysis:', error);
    res.status(500).json({ error: error.message });
  }
};

// Approva una GAP Analysis
exports.approveGapAnalysis = async (req, res) => {
  try {
    const { id } = req.params;
    const { userId, userName } = req.body;

    const gapAnalysis = await GapAnalysis.findById(id);
    if (!gapAnalysis) {
      return res.status(404).json({ error: 'GAP Analysis not found' });
    }

    gapAnalysis.status = 'approved';
    gapAnalysis.approvedAt = new Date();
    gapAnalysis.approvedBy = userId;

    await gapAnalysis.save();

    res.json({
      success: true,
      message: 'GAP Analysis approved successfully',
      gapAnalysis
    });
  } catch (error) {
    console.error('Error approving GAP Analysis:', error);
    res.status(500).json({ error: error.message });
  }
};

// Elimina una GAP Analysis
exports.deleteGapAnalysis = async (req, res) => {
  try {
    const { id } = req.params;

    const gapAnalysis = await GapAnalysis.findByIdAndDelete(id);
    if (!gapAnalysis) {
      return res.status(404).json({ error: 'GAP Analysis not found' });
    }

    res.json({
      success: true,
      message: 'GAP Analysis deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting GAP Analysis:', error);
    res.status(500).json({ error: error.message });
  }
};

// Genera PDF della GAP Analysis (preparazione dati)
exports.exportGapAnalysisToPdf = async (req, res) => {
  try {
    const { id } = req.params;

    const gapAnalysis = await GapAnalysis.findById(id)
      .populate('consultantId', 'name email')
      .populate('auditId');

    if (!gapAnalysis) {
      return res.status(404).json({ error: 'GAP Analysis not found' });
    }

    // Imposta headers per il download PRIMA di creare il PDF
    const fileName = `GAP-Analysis-${gapAnalysis.companyName}-${new Date().getTime()}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);

    // Crea il PDF
    const doc = new PDFDocument({
      size: 'A4',
      margin: 50,
      bufferPages: true
    });

    // Gestione errori del PDF
    doc.on('error', (err) => {
      console.error('PDF generation error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'PDF generation failed' });
      }
    });

    // Pipe il PDF direttamente alla risposta
    doc.pipe(res);

    // ===== HEADER =====
    doc.fontSize(24).font('Helvetica-Bold').text('GAP ANALYSIS REPORT', { align: 'center' });
    doc.fontSize(10).font('Helvetica').text(`Generated on ${new Date().toLocaleDateString('it-IT')}`, { align: 'center' });
    doc.moveDown(0.5);

    // ===== INFO AZIENDA =====
    doc.fontSize(14).font('Helvetica-Bold').text('Informazioni Azienda', { underline: true });
    doc.fontSize(11).font('Helvetica');
    doc.text(`Nome: ${gapAnalysis.companyName}`);
    doc.text(`Titolo GAP Analysis: ${gapAnalysis.title}`);
    doc.text(`Consulente: ${gapAnalysis.consultantName || 'N/A'}`);
    doc.text(`Data Creazione: ${new Date(gapAnalysis.createdAt).toLocaleDateString('it-IT')}`);
    doc.text(`Stato: ${gapAnalysis.status}`);
    doc.moveDown(1);

    // ===== SUMMARY CON CIFRE E COLORI =====
    if (gapAnalysis.summary) {
      drawSummaryStatistics(doc, gapAnalysis.summary);
    }

    // ===== CRITICAL GAPS GLOBALI CON BOX ROSSI =====
    if (gapAnalysis.criticalGaps && gapAnalysis.criticalGaps.length > 0) {
      doc.fontSize(14).font('Helvetica-Bold').fillColor('#000000').text('Critical Gaps Identified', 50, doc.y);
      doc.moveDown(0.8);

      gapAnalysis.criticalGaps.forEach((gap, idx) => {
        if (doc.y > 700) doc.addPage(); // Pagina nuova se necessario
        drawCriticalGapBox(doc, gap, idx + 1);
      });
      
      if (gapAnalysis.sections && gapAnalysis.sections.length > 0) {
        doc.addPage();
      }
    }

    // ===== SEZIONI DETTAGLIATE CON BOX COLORATI =====
    if (gapAnalysis.sections && gapAnalysis.sections.length > 0) {
      doc.fontSize(14).font('Helvetica-Bold').fillColor('#000000').text('Gap Analysis per Sezione', 50, doc.y);
      doc.moveDown(0.5);

      gapAnalysis.sections.forEach((section, idx) => {
        if (doc.y > 700) doc.addPage();

        // Header della sezione con priority badge
        const headerY = doc.y;
        doc.fontSize(12).font('Helvetica-Bold').fillColor('#000000').text(`${idx + 1}. ${section.title}`, 50, headerY);
        
        // Priority badge sulla destra
        if (section.priority) {
          drawPriorityBadge(doc, section.priority, 450, headerY);
        }
        
        doc.moveDown(0.8);

        // Contenuto della sezione con bordo leggero
        if (section.content) {
          doc.rect(50, doc.y, 500, 1).stroke('#CCCCCC');
          doc.moveDown(0.2);
          doc.fontSize(10).font('Helvetica').fillColor('#333333').text(section.content, 55, doc.y, { width: 440 });
          doc.moveDown(0.3);
        }

        // Raccomandazioni
        if (section.recommendations && section.recommendations.length > 0) {
          if (doc.y > 650) doc.addPage();
          doc.fontSize(10).font('Helvetica-Bold').fillColor('#1F2937').text('Raccomandazioni:', 55, doc.y);
          doc.moveDown(0.2);
          section.recommendations.forEach(rec => {
            doc.fontSize(9).fillColor('#4B5563').text(`• ${rec}`, 60, doc.y, { width: 435 });
            doc.moveDown(0.15);
          });
          doc.moveDown(0.2);
        }

        // Gap nella sezione
        if (section.gaps && section.gaps.length > 0) {
          if (doc.y > 650) doc.addPage();
          doc.fontSize(10).font('Helvetica-Bold').fillColor('#1F2937').text('Gap Identificati:', 55, doc.y);
          doc.moveDown(0.2);
          section.gaps.forEach(gap => {
            doc.fontSize(9).fillColor('#4B5563').text(`• ${gap}`, 60, doc.y, { width: 435 });
            doc.moveDown(0.15);
          });
          doc.moveDown(0.2);
        }

        // Rischi
        if (section.risks && section.risks.length > 0) {
          if (doc.y > 650) doc.addPage();
          doc.fontSize(10).font('Helvetica-Bold').fillColor('#DC2626').text('Identified Risks:', 55, doc.y);
          doc.moveDown(0.2);
          section.risks.forEach(risk => {
            const severityColor = risk.severity === 'critical' ? '#DC2626' : risk.severity === 'high' ? '#F97316' : '#EAB308';
            doc.fontSize(9).fillColor(severityColor).text(`• [${risk.severity?.toUpperCase()}] ${risk.description}`, 60, doc.y, { width: 435 });
            doc.moveDown(0.15);
          });
          doc.moveDown(0.3);
        }

        // Gap Critici nella sezione
        if (section.criticalGaps && section.criticalGaps.length > 0) {
          if (doc.y > 650) doc.addPage();
          doc.fontSize(10).font('Helvetica-Bold').fillColor('#DC2626').text('Gap Critici nella Sezione:', 55, doc.y);
          doc.moveDown(0.2);
          section.criticalGaps.forEach(gap => {
            doc.fontSize(9).fillColor('#7F1D1D').text(`• ${gap.title}`, 60, doc.y, { width: 435 });
            if (gap.description) {
              doc.fontSize(8).fillColor('#5F2121').text(gap.description, 70, doc.y + 3, { width: 415 });
              doc.moveDown(0.15);
            }
            doc.moveDown(0.15);
          });
          doc.moveDown(0.2);
        }

        // Gap Generici nella sezione
        if (section.genericGaps && section.genericGaps.length > 0) {
          if (doc.y > 650) doc.addPage();
          doc.fontSize(10).font('Helvetica-Bold').fillColor('#1F2937').text('Gap Generici:', 55, doc.y);
          doc.moveDown(0.2);
          section.genericGaps.forEach(gap => {
            doc.fontSize(9).fillColor('#4B5563').text(`• ${gap.title}`, 60, doc.y, { width: 435 });
            doc.moveDown(0.15);
          });
          doc.moveDown(0.3);
        }

        // Separatore tra sezioni
        doc.moveTo(50, doc.y + 5).lineTo(550, doc.y + 5).stroke('#E5E7EB');
        doc.moveDown(0.8);
      });
    }

    // ===== TIMELINE CON COLORI =====
    if (gapAnalysis.timeline && (gapAnalysis.timeline.immediate || gapAnalysis.timeline.shortTerm || gapAnalysis.timeline.mediumTerm || gapAnalysis.timeline.longTerm)) {
      doc.addPage();
      doc.fontSize(14).font('Helvetica-Bold').fillColor('#000000').text('Timeline di Implementazione', 50, doc.y);
      doc.moveDown(0.8);

      // Immediate - Red
      if (gapAnalysis.timeline.immediate) {
        if (doc.y > 700) doc.addPage();
        doc.rect(50, doc.y, 500, 20).fillAndStroke('#FECACA', '#DC2626');
        doc.fontSize(11).font('Helvetica-Bold').fillColor('#7F1D1D').text('Immediate (0-30 days)', 58, doc.y + 5, { width: 484 });
        doc.moveDown(1.5);
        doc.fontSize(10).font('Helvetica').fillColor('#333333').text(gapAnalysis.timeline.immediate, 55, doc.y, { width: 440 });
        doc.moveDown(0.5);
      }

      // Short Term - Orange
      if (gapAnalysis.timeline.shortTerm) {
        if (doc.y > 700) doc.addPage();
        doc.rect(50, doc.y, 500, 20).fillAndStroke('#FED7AA', '#F97316');
        doc.fontSize(11).font('Helvetica-Bold').fillColor('#92400E').text('Short Term (30-90 days)', 58, doc.y + 5, { width: 484 });
        doc.moveDown(1.5);
        doc.fontSize(10).font('Helvetica').fillColor('#333333').text(gapAnalysis.timeline.shortTerm, 55, doc.y, { width: 440 });
        doc.moveDown(0.5);
      }

      // Medium Term - Yellow
      if (gapAnalysis.timeline.mediumTerm) {
        if (doc.y > 700) doc.addPage();
        doc.rect(50, doc.y, 500, 20).fillAndStroke('#FEF08A', '#EAB308');
        doc.fontSize(11).font('Helvetica-Bold').fillColor('#713F12').text('Medium Term (90-180 days)', 58, doc.y + 5, { width: 484 });
        doc.moveDown(1.5);
        doc.fontSize(10).font('Helvetica').fillColor('#333333').text(gapAnalysis.timeline.mediumTerm, 55, doc.y, { width: 440 });
        doc.moveDown(0.5);
      }

      // Long Term - Blue
      if (gapAnalysis.timeline.longTerm) {
        if (doc.y > 700) doc.addPage();
        doc.rect(50, doc.y, 500, 20).fillAndStroke('#DBEAFE', '#3B82F6');
        doc.fontSize(11).font('Helvetica-Bold').fillColor('#1E40AF').text('Long Term (180+ days)', 58, doc.y + 5, { width: 484 });
        doc.moveDown(1.5);
        doc.fontSize(10).font('Helvetica').fillColor('#333333').text(gapAnalysis.timeline.longTerm, 55, doc.y, { width: 440 });
        doc.moveDown(0.5);
      }
    }

    // ===== DETAILED ANALYSIS =====
    if (gapAnalysis.content) {
      doc.addPage();
      doc.fontSize(14).font('Helvetica-Bold').fillColor('#000000').text('Analisi Dettagliata', 50, doc.y);
      doc.moveDown(0.5);
      doc.fontSize(10).font('Helvetica').fillColor('#333333').text(gapAnalysis.content, 50, doc.y, { width: 500 });
    }

    // ===== FOOTER =====
    doc.fontSize(8).font('Helvetica').fillColor('#999999').text(`GAP Analysis ID: ${gapAnalysis._id}`, 50, doc.page.height - 50, { align: 'center' });

    // Finalizza il PDF
    doc.end();

  } catch (error) {
    console.error('Error exporting GAP Analysis to PDF:', error);
    if (!res.headersSent) {
      res.status(500).json({ error: error.message });
    }
  }
};

// Get latest GAP Analysis by companyId (for n8n)
exports.getLatestGapAnalysisByCompany = async (req, res) => {
  try {
    const { companyId } = req.params;
    console.log('🔍 getLatestGapAnalysisByCompany called with companyId:', companyId);
    console.log('🔍 companyId type:', typeof companyId);
    console.log('🔍 companyId length:', companyId?.length);
    console.log('🔍 Full request params:', req.params);

    if (!companyId) {
      console.log('❌ companyId is missing');
      return res.status(400).json({ error: 'companyId is required' });
    }

    // Convert string to ObjectId
    let objectId;
    try {
      const trimmedId = companyId.trim();
      console.log('🔍 trimmed companyId:', trimmedId, 'length:', trimmedId.length);
      objectId = new mongoose.Types.ObjectId(trimmedId);
      console.log('✅ ObjectId created successfully:', objectId);
    } catch (err) {
      console.log('❌ Invalid companyId format:', companyId);
      console.log('❌ Error:', err.message);
      return res.status(400).json({ error: 'Invalid companyId format', received: companyId, length: companyId?.length });
    }

    const gapAnalysis = await GapAnalysis.findOne({ companyId: objectId })
      .sort({ createdAt: -1 });

    console.log('✅ GapAnalysis found:', gapAnalysis ? `${gapAnalysis._id}` : 'null');
    if (!gapAnalysis) {
      console.log('❌ No GAP Analysis found for company:', companyId);
      return res.status(404).json({ error: 'No GAP Analysis found for this company', companyId });
    }

    res.json(gapAnalysis);
  } catch (error) {
    console.error('❌ Error in getLatestGapAnalysisByCompany:', error.message);
    res.status(500).json({ error: error.message });
  }
};

