
const Audit = require('../models/audit.model');
const User = require('../models/user.model');

const defaultQuestions = [
    { id: 'gov_1', category: 'Governance', text: { it: 'L’azienda ha formalizzato l’impegno alla sostenibilità in documenti ufficiali (es. statuto, mission, codice etico)?', en: 'Has the company formalized its commitment to sustainability in official documents (e.g., statute, mission, code of ethics)?' } },
    { id: 'gov_2', category: 'Governance', text: { it: 'Esistono ruoli e responsabilità ESG chiaramente assegnati (es. comitato, delega CdA, responsabile ESG)?', en: 'Are there clearly assigned ESG roles and responsibilities (e.g., committee, board delegation, ESG manager)?' } },
    { id: 'gov_3', category: 'Governance', text: { it: 'Il CdA o la direzione ricevono periodicamente aggiornamenti sulla performance ESG?', en: 'Does the Board of Directors or management periodically receive updates on ESG performance?' } },
    { id: 'gov_4', category: 'Governance', text: { it: 'Sono previsti sistemi di incentivazione legati a obiettivi ESG (bonus, valutazioni performance)?', en: 'Are there incentive systems linked to ESG objectives (e.g., bonuses, performance evaluations)?' } },
    { id: 'gov_5', category: 'Governance', text: { it: 'Sono integrate le competenze ESG nei profili dei membri del CdA o dei dirigenti?', en: 'Are ESG skills integrated into the profiles of Board members or executives?' } },
    { id: 'gov_6', category: 'Governance', text: { it: 'È attivo un sistema di gestione dei rischi che includa rischi ambientali, sociali e reputazionali?', en: 'Is there a risk management system that includes environmental, social, and reputational risks?' } },
    { id: 'gov_7', category: 'Governance', text: { it: 'Sono previste procedure di formazione del management e del personale sui temi ESG?', en: 'Are there training procedures for management and staff on ESG topics?' } },
    { id: 'gov_8', category: 'Governance', text: { it: 'Come vengono gestiti i conflitti di interesse legati a temi etici o ambientali?', en: 'How are conflicts of interest related to ethical or environmental issues managed?' } },
    { id: 'str_1', category: 'Strategia', text: { it: 'La sostenibilità è integrata nel piano industriale o rimane un documento separato?', en: 'Is sustainability integrated into the business plan or does it remain a separate document?' } },
    { id: 'str_2', category: 'Strategia', text: { it: 'L’azienda ha identificato e valutato gli impatti materiali secondo il principio di doppia materialità?', en: 'Has the company identified and assessed its material impacts according to the double materiality principle?' } },
    { id: 'str_3', category: 'Strategia', text: { it: 'Sono state mappate opportunità e rischi legati alla transizione ecologica e digitale?', en: 'Have opportunities and risks related to the ecological and digital transition been mapped?' } },
    { id: 'str_4', category: 'Strategia', text: { it: 'Esistono obiettivi di medio-lungo periodo (5-10 anni) in linea con SDGs e Accordo di Parigi?', en: 'Are there medium-long term (5-10 years) objectives in line with the SDGs and the Paris Agreement?' } },
    { id: 'str_5', category: 'Strategia', text: { it: 'L’azienda dispone di scenari e analisi prospettiche sui rischi climatici?', en: 'Does the company have scenarios and forward-looking analyses of climate risks?' } },
    { id: 'str_6', category: 'Strategia', text: { it: 'Sono stati definiti target quantitativi (es. riduzione emissioni, gender balance)?', en: 'Have quantitative targets been defined (e.g., emissions reduction, gender balance)?' } },
    { id: 'str_7', category: 'Strategia', text: { it: 'È attivo un processo di revisione periodica della strategia ESG (es. ogni 2-3 anni)?', en: 'Is there a periodic review process for the ESG strategy (e.g., every 2-3 years)?' } },
    { id: 'str_8', category: 'Strategia', text: { it: 'Come viene garantita la coerenza tra strategia ESG e core business?', en: 'How is coherence between the ESG strategy and the core business ensured?' } },
    { id: 'sh_1', category: 'Stakeholder engagement', text: { it: 'Gli stakeholder sono stati mappati e classificati per rilevanza e impatto?', en: 'Have stakeholders been mapped and classified by relevance and impact?' } },
    { id: 'sh_2', category: 'Stakeholder engagement', text: { it: 'Sono definiti canali strutturati di dialogo (survey, focus group, incontri periodici)?', en: 'Are structured dialogue channels defined (e.g., surveys, focus groups, periodic meetings)?' } },
    { id: 'sh_3', category: 'Stakeholder engagement', text: { it: 'Gli stakeholder partecipano alla definizione della strategia ESG (es. consultazioni)?', en: 'Do stakeholders participate in defining the ESG strategy (e.g., consultations)?' } },
    { id: 'sh_4', category: 'Stakeholder engagement', text: { it: 'Esistono meccanismi di gestione reclami e whistleblowing accessibili e trasparenti?', en: 'Are there accessible and transparent complaint management and whistleblowing mechanisms?' } },
    { id: 'sh_5', category: 'Stakeholder engagement', text: { it: 'L’azienda documenta in che modo i feedback degli stakeholder hanno influito sulle decisioni?', en: 'Does the company document how stakeholder feedback has influenced decisions?' } },
    { id: 'sh_6', category: 'Stakeholder engagement', text: { it: 'Sono coinvolti anche stakeholder vulnerabili o meno rappresentati (es. comunità locali, giovani)?', en: 'Are vulnerable or underrepresented stakeholders also involved (e.g., local communities, youth)?' } },
    { id: 'sh_7', category: 'Stakeholder engagement', text: { it: 'Viene rendicontata la frequenza e la qualità del dialogo con stakeholder chiave?', en: 'Is the frequency and quality of dialogue with key stakeholders reported?' } },
    { id: 'sh_8', category: 'Stakeholder engagement', text: { it: 'È attivo un sistema di stakeholder materiality assessment per aggiornare periodicamente i temi rilevanti?', en: 'Is a stakeholder materiality assessment system in place to periodically update relevant topics?' } },
    { id: 'pol_1', category: 'Politiche e procedure', text: { it: 'L’azienda ha adottato un codice etico vincolante per dipendenti e fornitori?', en: 'Has the company adopted a binding code of ethics for employees and suppliers?' } },
    { id: 'pol_2', category: 'Politiche e procedure', text: { it: 'Sono presenti policy ambientali con target misurabili (es. emissioni, rifiuti, energia)?', en: 'Are there environmental policies with measurable targets (e.g., emissions, waste, energy)?' } },
    { id: 'pol_3', category: 'Politiche e procedure', text: { it: 'Sono attive politiche per i diritti umani lungo tutta la catena di valore?', en: 'Are human rights policies active throughout the value chain?' } },
    { id: 'pol_4', category: 'Politiche e procedure', text: { it: 'È in vigore una politica di diversità, equità e inclusione (DEI)?', en: 'Is a diversity, equity, and inclusion (DEI) policy in effect?' } },
    { id: 'pol_5', category: 'Politiche e procedure', text: { it: 'Sono previste procedure anticorruzione e antiriciclaggio?', en: 'Are there anti-corruption and anti-money laundering procedures in place?' } },
    { id: 'pol_6', category: 'Politiche e procedure', text: { it: 'È presente un piano salute e sicurezza aggiornato e monitorato?', en: 'Is there an updated and monitored health and safety plan?' } },
    { id: 'pol_7', category: 'Politiche e procedure', text: { it: 'Le policy sono comunicate e diffuse a tutti i dipendenti e partner?', en: 'Are policies communicated and disseminated to all employees and partners?' } },
    { id: 'pol_8', category: 'Politiche e procedure', text: { it: 'Sono definiti processi di aggiornamento periodico delle policy (es. ogni 2 anni)?', en: 'Are periodic policy update processes defined (e.g., every 2 years)?' } },
    { id: 'vc_1', category: 'Catena del valore', text: { it: 'I fornitori sono valutati con criteri ESG standardizzati e documentati?', en: 'Are suppliers evaluated with standardized and documented ESG criteria?' } },
    { id: 'vc_2', category: 'Catena del valore', text: { it: 'Sono previste clausole contrattuali ESG nei rapporti di fornitura?', en: 'Are ESG contractual clauses included in supply agreements?' } },
    { id: 'vc_3', category: 'Catena del valore', text: { it: 'Esistono audit periodici o verifiche sui fornitori critici?', en: 'Are there periodic audits or checks on critical suppliers?' } },
    { id: 'vc_4', category: 'Catena del valore', text: { it: 'Sono promossi programmi di formazione e supporto ESG per i fornitori?', en: 'Are ESG training and support programs for suppliers promoted?' } },
    { id: 'vc_5', category: 'Catena del valore', text: { it: 'L’azienda mappa gli impatti lungo l’intera catena del valore (a monte e a valle)?', en: 'Does the company map impacts along the entire value chain (upstream and downstream)?' } },
    { id: 'vc_6', category: 'Catena del valore', text: { it: 'Sono attivi programmi di eco-design o riduzione dell’impatto dei prodotti/servizi?', en: 'Are eco-design or product/service impact reduction programs in place?' } },
    { id: 'vc_7', category: 'Catena del valore', text: { it: 'La logistica e i trasporti sono monitorati per riduzione emissioni?', en: 'Are logistics and transportation monitored for emissions reduction?' } },
    { id: 'vc_8', category: 'Catena del valore', text: { it: 'L’azienda collabora con i clienti per migliorare l’impatto del consumo e post-consumo?', en: 'Does the company collaborate with customers to improve the impact of consumption and post-consumption?' } },
    { id: 'pr_1', category: 'Performance e reporting', text: { it: 'L’azienda misura consumi di energia, acqua, rifiuti ed emissioni Scope 1, 2 e 3?', en: 'Does the company measure energy, water, waste consumption, and Scope 1, 2, and 3 emissions?' } },
    { id: 'pr_2', category: 'Performance e reporting', text: { it: 'Sono raccolti indicatori sociali (es. numero dipendenti, genere, età, infortuni, formazione)?', en: 'Are social indicators collected (e.g., number of employees, gender, age, injuries, training)?' } },
    { id: 'pr_3', category: 'Performance e reporting', text: { it: 'È predisposto un inventario GHG conforme al GHG Protocol?', en: 'Is a GHG inventory prepared in accordance with the GHG Protocol?' } },
    { id: 'pr_4', category: 'Performance e reporting', text: { it: 'Gli indicatori sono allineati a standard riconosciuti (GRI, ESRS, SDGs)?', en: 'Are the indicators aligned with recognized standards (GRI, ESRS, SDGs)?' } },
    { id: 'pr_5', category: 'Performance e reporting', text: { it: 'L’azienda pubblica un bilancio di sostenibilità o relazione volontaria annuale?', en: 'Does the company publish an annual sustainability report or voluntary statement?' } },
    { id: 'pr_6', category: 'Performance e reporting', text: { it: 'È previsto un processo di assurance esterna dei dati ESG?', en: 'Is there an external assurance process for ESG data?' } },
    { id: 'pr_7', category: 'Performance e reporting', text: { it: 'Sono disponibili sistemi digitali per la raccolta e validazione dei dati ESG?', en: 'Are digital systems available for collecting and validating ESG data?' } },
    { id: 'pr_8', category: 'Performance e reporting', text: { it: 'È monitorata la coerenza tra target definiti e risultati raggiunti?', en: 'Is the consistency between defined targets and achieved results monitored?' } },
    { id: 'ci_1', category: 'Innovazione e miglioramento continuo', text: { it: 'L’azienda investe in ricerca e sviluppo per soluzioni sostenibili e circolari?', en: 'Does the company invest in research and development for sustainable and circular solutions?' } },
    { id: 'ci_2', category: 'Innovazione e miglioramento continuo', text: { it: 'Sono attivi progetti di transizione energetica (es. fotovoltaico, efficienza energetica)?', en: 'Are energy transition projects active (e.g., photovoltaics, energy efficiency)?' } },
    { id: 'ci_3', category: 'Innovazione e miglioramento continuo', text: { it: 'È utilizzato il metodo LCA (Life Cycle Assessment) per prodotti e processi?', en: 'Is the LCA (Life Cycle Assessment) method used for products and processes?' } },
    { id: 'ci_4', category: 'Innovazione e miglioramento continuo', text: { it: 'Sono definiti obiettivi progressivi di miglioramento delle performance ESG?', en: 'Are progressive ESG performance improvement goals defined?' } },
    { id: 'ci_5', category: 'Innovazione e miglioramento continuo', text: { it: 'L’azienda partecipa a partnership o cluster innovativi sulla sostenibilità?', en: 'Does the company participate in innovative partnerships or clusters on sustainability?' } },
    { id: 'ci_6', category: 'Innovazione e miglioramento continuo', text: { it: 'È previsto un sistema per monitorare l’impatto delle innovazioni implementate?', en: 'Is there a system to monitor the impact of implemented innovations?' } },
    { id: 'ci_7', category: 'Innovazione e miglioramento continuo', text: { it: 'Sono comunicati in modo trasparente agli stakeholder i risultati dell’innovazione?', en: 'Are the results of innovation communicated transparently to stakeholders?' } },
    { id: 'ci_8', category: 'Innovazione e miglioramento continuo', text: { it: 'Esiste un piano di formazione continua per aggiornare competenze ESG interne?', en: 'Is there a continuous training plan to update internal ESG skills?' } }
];


exports.getOrCreateAudit = async (req, res) => {
    let companyId;
    try {
        if (req.user.role === 'company') {
            companyId = req.user._id;
        } else if (req.user.role === 'consultant') {
            companyId = req.query.companyId;
            if (!companyId) {
                return res.status(400).json({ message: 'Company ID is required for consultants.' });
            }
            // Security check
            const company = await User.findById(companyId);
            if (!company || !company.consultantId || company.consultantId.toString() !== req.user._id.toString()) {
                return res.status(403).json({ message: 'Not authorized to view this company\'s audit.' });
            }
        } else {
            return res.status(403).json({ message: 'User role not permitted.' });
        }

        let audit = await Audit.findOne({ companyId });

        if (!audit) {
            audit = await Audit.create({
                companyId,
                questions: defaultQuestions.map(q => ({...q, answer: ''})),
                status: 'not_started',
            });
        }
        res.json(audit);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

exports.updateAudit = async (req, res) => {
    const { questions } = req.body;
    const companyId = req.user._id;

    try {
        let audit = await Audit.findOne({ companyId });
        if (!audit) {
            return res.status(404).json({ message: 'Audit not found.' });
        }

        if (questions && Array.isArray(questions)) {
            questions.forEach(updatedQ => {
                const dbQ = audit.questions.find(q => q.id === updatedQ.id);
                if (dbQ) {
                    dbQ.answer = updatedQ.answer || '';
                }
            });
        }
        
        const hasAnswers = audit.questions.some(q => q.answer && q.answer.trim() !== '');
        
        if (audit.status !== 'completed') {
            audit.status = hasAnswers ? 'in_progress' : 'not_started';
        }
        
        await audit.save();
        res.json(audit);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

exports.approveAudit = async (req, res) => {
    const { auditId } = req.body;
    try {
        const audit = await Audit.findById(auditId);
        if (!audit) return res.status(404).json({ message: "Audit not found." });

        const company = await User.findById(audit.companyId);
        if (!company || !company.consultantId || company.consultantId.toString() !== req.user._id.toString()) {
            return res.status(403).json({ message: 'Not authorized to approve this audit.' });
        }
        
        audit.status = 'completed';
        audit.revisionComments = undefined;
        await audit.save();
        res.json(audit);

    } catch (error) {
         res.status(500).json({ message: 'Server error' });
    }
};

exports.requestAuditChanges = async (req, res) => {
    const { auditId, comments } = req.body;
    if (!comments) return res.status(400).json({ message: "Comments are required." });
    
    try {
        const audit = await Audit.findById(auditId);
        if (!audit) return res.status(404).json({ message: "Audit not found." });

        const company = await User.findById(audit.companyId);
        if (!company || !company.consultantId || company.consultantId.toString() !== req.user._id.toString()) {
            return res.status(403).json({ message: 'Not authorized to modify this audit.' });
        }

        audit.status = 'needs_revision';
        audit.revisionComments = comments;
        await audit.save();
        res.json(audit);

    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
};

exports.getAuditById = async (req, res) => {
    const { auditId } = req.params;
    console.log('🔍 getAuditById called with auditId:', auditId);
    try {
        const audit = await Audit.findById(auditId);
        console.log('✅ Audit found:', audit ? `${audit._id}` : 'null');
        if (!audit) {
            console.log('❌ Audit not found for ID:', auditId);
            return res.status(404).json({ message: 'Audit not found.', auditId });
        }
        res.json(audit);
    } catch (error) {
        console.error('❌ Error in getAuditById:', error.message);
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};

exports.reopenAudit = async (req, res) => {
    const { auditId } = req.body;
    try {
        const audit = await Audit.findById(auditId);
        if (!audit) return res.status(404).json({ message: "Audit not found." });

        const company = await User.findById(audit.companyId);
        if (!company || !company.consultantId || company.consultantId.toString() !== req.user._id.toString()) {
            return res.status(403).json({ message: 'Not authorized to reopen this audit.' });
        }

        audit.status = 'in_progress';
        audit.revisionComments = undefined;
        await audit.save();
        res.json(audit);

    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
};