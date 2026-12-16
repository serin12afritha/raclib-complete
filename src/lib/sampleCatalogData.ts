import type { Book, Department, Rack, StudentRecord, StudentRollIndex } from '../types';
import {
  DEFAULT_SHELVES,
  INITIAL_DEPARTMENTS,
  normalizeRollNumber,
  rollToSyntheticAuthEmail,
  toFirestoreSafeId,
} from './constants';

interface SeedBookTemplate {
  title: string;
  author: string;
  subject: string;
  publisher: string;
  edition: string;
  publicationYear: string;
  totalCopies: number;
  description: string;
}

const RACK_ALLOCATIONS: Record<string, number> = {
  'dept-01': 3, // TAM
  'dept-02': 3, // ENG
  'dept-03': 3, // MAT
  'dept-04': 4, // COM
  'dept-05': 3, // BIO
  'dept-06': 4, // CS
  'dept-07': 3, // BBA
  'dept-08': 4, // IT
  'dept-09': 3, // BCA
  'dept-10': 3, // COMCA
  'dept-11': 3, // N&D
  'dept-12': 4, // AI&ML
  'dept-13': 3, // COMBM
  'dept-14': 4, // DS
  'dept-15': 3, // BIOTECH
}; // Total = 50 racks

function safeRackPrefix(code: string): string {
  return code.replace(/[^A-Z0-9]/g, '');
}

export function generate50SampleRacks(
  departments: Array<Omit<Department, 'createdAt' | 'updatedAt'>> = INITIAL_DEPARTMENTS
): Array<Omit<Rack, 'createdAt' | 'updatedAt'>> {
  const racks: Array<Omit<Rack, 'createdAt' | 'updatedAt'>> = [];
  for (const dept of departments) {
    const count = RACK_ALLOCATIONS[dept.id] ?? 3;
    const prefix = safeRackPrefix(dept.code);
    for (let i = 1; i <= count; i++) {
      const rackCode = `${prefix}-R${String(i).padStart(2, '0')}`;
      racks.push({
        id: toFirestoreSafeId(rackCode),
        rackCode,
        departmentId: dept.id,
        departmentName: dept.name,
        shelfCount: 4,
        shelves: [...DEFAULT_SHELVES],
        notes: `SAMPLE DATA – TO BE VERIFIED · ${dept.name} bay ${i}`,
        isSampleData: true,
      });
    }
  }
  return racks;
}

const DEPARTMENT_BOOKS_CATALOG: Record<string, SeedBookTemplate[]> = {
  'dept-01': [
    { title: 'Thirukkural: Classical Commentary Edition', author: 'Thiruvalluvar (Ed. Mu. Varadarajan)', subject: 'Tamil Ethics & Classical Literature', publisher: 'Pari Nilayam', edition: 'Academic Edition', publicationYear: '2018', totalCopies: 5, description: 'Classical ethical couplets with traditional and modern Tamil academic commentary.' },
    { title: 'Tolkappiyam: Ezhuthathikaram Study Guide', author: 'Tolkappiyar (Ed. Ilampooranar)', subject: 'Tamil Grammar & Phonology', publisher: 'South India Saiva Siddhanta Works', edition: 'Revised', publicationYear: '2017', totalCopies: 3, description: 'Ancient Tamil grammatical treatise covering phonology and morphology.' },
    { title: 'Silappathikaram: Epic Analysis', author: 'Ilango Adigal', subject: 'Sangam & Post-Sangam Epics', publisher: 'Tamil University Press', edition: 'Scholarly Edition', publicationYear: '2019', totalCopies: 4, description: 'Annotated undergraduate text exploring the classical Tamil epic of Puhar and Madurai.' },
    { title: 'Manimekalai: Critical Reader', author: 'Seethalai Sathanar', subject: 'Classical Tamil Epics', publisher: 'New Century Book House', edition: '3rd Edition', publicationYear: '2016', totalCopies: 3, description: 'Philosophical and narrative analysis of the Buddhist Tamil epic Manimekalai.' },
    { title: 'Purananuru: Heroic Anthology', author: 'Sangam Poets (Ed. Avvai S. Duraisamy)', subject: 'Sangam Poetry', publisher: 'Kazhagam Publications', edition: 'University Edition', publicationYear: '2015', totalCopies: 4, description: 'Historical and ethical poems from the Sangam Puram tradition.' },
    { title: 'Akananuru: Classical Love Lyrics', author: 'Rudrasarman (Compiler)', subject: 'Sangam Poetry', publisher: 'Pari Nilayam', edition: '2nd Edition', publicationYear: '2018', totalCopies: 3, description: 'Poetic landscapes (Tinai) and classical Tamil Akam literary conventions.' },
    { title: 'Kuruntokai: Selected Verses', author: 'U.V. Swaminatha Iyer (Ed.)', subject: 'Sangam Classics', publisher: 'Dr. U.V.S. Library', edition: 'Centenary Edition', publicationYear: '2020', totalCopies: 4, description: 'Concise classical Sangam lyrics with lexical notes for degree courses.' },
    { title: 'Kamba Ramayanam: Ayodhya Kandam', author: 'Kambar', subject: 'Medieval Tamil Literature', publisher: 'Kamban Kazhagam', edition: 'Annotated', publicationYear: '2017', totalCopies: 3, description: 'Literary meter, character study, and poetic craft in medieval Tamil epic verse.' },
    { title: 'Nannool: Complete Grammar Text', author: 'Pavanandi Munivar', subject: 'Tamil Grammar', publisher: 'Mullai Pathippagam', edition: '4th Edition', publicationYear: '2019', totalCopies: 5, description: 'Standardized Tamil morphological and syntactic rules for collegiate study.' },
    { title: 'Tamil Ilakkiya Varalaru', author: 'Dr. Mu. Varadarajan', subject: 'History of Tamil Literature', publisher: 'Sahitya Akademi', edition: '12th Reprint', publicationYear: '2021', totalCopies: 6, description: 'Comprehensive survey of Tamil literature from the Sangam period to modern writing.' },
    { title: 'Bharathiyar Kavithaigal: Complete Works', author: 'Subramania Bharathi', subject: 'Modern Tamil Poetry', publisher: 'Vanathi Pathippagam', edition: 'Complete Edition', publicationYear: '2020', totalCopies: 5, description: 'Collected nationalist, devotional, and reformist poetry of Mahakavi Bharathi.' },
    { title: 'Bharathidasan Kavithaigal', author: 'Bharathidasan', subject: 'Modern Tamil Poetry', publisher: 'Poompuhar Pathippagam', edition: '3rd Edition', publicationYear: '2018', totalCopies: 4, description: 'Social reformist and nature poetry in early twentieth-century Tamil verse.' },
    { title: 'Ponniyin Selvan: Literary Perspectives', author: 'Kalki Krishnamurthy', subject: 'Tamil Historical Fiction', publisher: 'Vikatan Prasuram', edition: 'Academic Companion', publicationYear: '2021', totalCopies: 4, description: 'Narrative structure and Chola historical context in Tamil fiction.' },
    { title: 'Sivakamiyin Sabatham', author: 'Kalki Krishnamurthy', subject: 'Tamil Historical Fiction', publisher: 'Vanathi Pathippagam', edition: 'Reprint', publicationYear: '2019', totalCopies: 3, description: 'Pallava art, architecture, and dramatic prose in classic Tamil novel form.' },
    { title: 'Agal Vilakku', author: 'Mu. Varadarajan', subject: 'Modern Tamil Novel', publisher: 'Pari Nilayam', edition: 'Academic Print', publicationYear: '2017', totalCopies: 4, description: 'Sahitya Akademi winning novel examined for characterization and prose style.' },
    { title: 'Sila Nerangalil Sila Manithargal', author: 'Jayakanthan', subject: 'Modern Tamil Fiction', publisher: 'Meenakshi Puthaka Nilayam', edition: '5th Edition', publicationYear: '2020', totalCopies: 3, description: 'Psychological realism and urban social themes in modern Tamil literature.' },
    { title: 'Thembavani: Selected Cantos', author: 'Veeramamunivar', subject: 'Devotional & Classical Tamil', publisher: 'Tamil Sangam Press', edition: 'Study Edition', publicationYear: '2016', totalCopies: 2, description: 'Classical epic composition and Tamil prose lexicography.' },
    { title: 'Thiruppavai & Thiruvempavai', author: 'Andal & Manickavasagar', subject: 'Bhakti Literature', publisher: 'Lifco Publications', edition: 'Annotated', publicationYear: '2018', totalCopies: 4, description: 'Devotional hymns illustrating Bhakti movement poetics in Tamil Nadu.' },
    { title: 'Tamil Mozhi Varalaru', author: 'Dr. S. Sakthivel', subject: 'Dravidian Linguistics', publisher: 'Manivasagar Pathippagam', edition: '2nd Edition', publicationYear: '2019', totalCopies: 3, description: 'Historical evolution of spoken and literary Tamil phonology and script.' },
    { title: 'Naveena Tamil Ilakkiya Thiranaivu', author: 'Ka. Naa. Subramanyam', subject: 'Tamil Literary Criticism', publisher: 'Kalachuvadu', edition: 'Revised Edition', publicationYear: '2021', totalCopies: 3, description: 'Modern critical frameworks applied to Tamil short stories and poetry.' },
  ],
  'dept-02': [
    { title: 'A Glossary of Literary Terms', author: 'M.H. Abrams, Geoffrey Harpham', subject: 'Literary Criticism & Terminology', publisher: 'Cengage Learning', edition: '11th Edition', publicationYear: '2015', totalCopies: 5, description: 'Essential reference for literary movements, poetic forms, and critical vocabulary.' },
    { title: 'English Phonetics and Phonology', author: 'Peter Roach', subject: 'Linguistics & Phonetics', publisher: 'Cambridge University Press', edition: '4th Edition', publicationYear: '2009', totalCopies: 4, description: 'Foundational coursebook on English speech sounds, stress, and intonation.' },
    { title: 'An Outline History of English Literature', author: 'William Henry Hudson', subject: 'Literary History', publisher: 'Atlantic Publishers', edition: 'Revised', publicationYear: '2018', totalCopies: 5, description: 'Chronological survey of English prose, drama, and poetry from Chaucer onward.' },
    { title: 'The Tempest: Annotated Student Edition', author: 'William Shakespeare', subject: 'Renaissance Drama', publisher: 'Oxford University Press', edition: 'Oxford School', publicationYear: '2016', totalCopies: 4, description: 'Complete dramatic text with textual notes, commentary, and staging history.' },
    { title: 'Macbeth: Critical Edition', author: 'William Shakespeare', subject: 'Tragedy & Drama', publisher: 'Bloomsbury Arden', edition: '3rd Series', publicationYear: '2015', totalCopies: 4, description: 'Detailed scholarly commentary on themes of ambition, guilt, and kingship.' },
    { title: 'Pride and Prejudice', author: 'Jane Austen', subject: '19th Century British Fiction', publisher: 'Penguin Classics', edition: 'Annotated', publicationYear: '2014', totalCopies: 5, description: 'Classic novel of manners examined for irony, social satire, and narrative voice.' },
    { title: 'Great Expectations', author: 'Charles Dickens', subject: 'Victorian Literature', publisher: 'Oxford World Classics', edition: 'Revised', publicationYear: '2017', totalCopies: 3, description: 'Bildungsroman exploring class mobility and moral growth in Victorian England.' },
    { title: 'Wuthering Heights', author: 'Emily Bronte', subject: 'Victorian Fiction', publisher: 'Norton Critical', edition: '5th Edition', publicationYear: '2019', totalCopies: 3, description: 'Gothic narrative structure with critical essays on Yorkshire moors symbolism.' },
    { title: 'A Portrait of the Artist as a Young Man', author: 'James Joyce', subject: 'Modernist Fiction', publisher: 'Penguin Classics', edition: 'Critical Text', publicationYear: '2016', totalCopies: 3, description: 'Stream-of-consciousness narrative and modernist aesthetics.' },
    { title: 'To the Lighthouse', author: 'Virginia Woolf', subject: 'Modernist Literature', publisher: 'Oxford University Press', edition: 'Annotated', publicationYear: '2018', totalCopies: 3, description: 'Experimental perspective and temporal structure in twentieth-century British fiction.' },
    { title: 'Beginning Theory: An Introduction to Literary and Cultural Theory', author: 'Peter Barry', subject: 'Literary Theory', publisher: 'Manchester University Press', edition: '4th Edition', publicationYear: '2017', totalCopies: 4, description: 'Clear introduction to structuralism, post-colonialism, feminism, and ecocriticism.' },
    { title: 'Indian Writing in English', author: 'K.R. Srinivasa Iyengar', subject: 'Indian English Literature', publisher: 'Sterling Publishers', edition: 'Updated Edition', publicationYear: '2019', totalCopies: 4, description: 'Historical survey of Indian English poetry, fiction, and non-fiction prose.' },
    { title: 'The Guide', author: 'R.K. Narayan', subject: 'Indian English Fiction', publisher: 'Indian Thought Publications', edition: 'Academic Print', publicationYear: '2018', totalCopies: 5, description: 'Malgudi fiction exploring irony, transformation, and Indian modernity.' },
    { title: 'Kanthapura', author: 'Raja Rao', subject: 'Indian English Fiction', publisher: 'Oxford University Press', edition: '2nd Edition', publicationYear: '2015', totalCopies: 4, description: 'Oral storytelling style portraying the Gandhian movement in a South Indian village.' },
    { title: 'Gitanjali: Song Offerings', author: 'Rabindranath Tagore', subject: 'Indian Poetry in Translation', publisher: 'Macmillan', edition: 'Centenary Print', publicationYear: '2016', totalCopies: 4, description: 'Lyrical prose poems exploring humanism, nature, and spirituality.' },
    { title: 'Things Fall Apart', author: 'Chinua Achebe', subject: 'Postcolonial World Literature', publisher: 'Penguin Books', edition: 'Academic Edition', publicationYear: '2017', totalCopies: 4, description: 'Foundational African novel examining colonial encounter and cultural resilience.' },
    { title: 'A History of the English Language', author: 'Albert C. Baugh, Thomas Cable', subject: 'History of English', publisher: 'Routledge', edition: '6th Edition', publicationYear: '2013', totalCopies: 3, description: 'Evolution of Old, Middle, and Modern English vocabulary and grammar.' },
    { title: 'Practical Criticism', author: 'I.A. Richards', subject: 'Literary Criticism', publisher: 'Routledge', edition: 'Classic Reprint', publicationYear: '2017', totalCopies: 3, description: 'Close reading techniques for analyzing rhythm, tone, and imagery in poetry.' },
    { title: 'The Waste Land and Other Poems', author: 'T.S. Eliot', subject: 'Modern Poetry', publisher: 'Faber and Faber', edition: 'Annotated', publicationYear: '2015', totalCopies: 3, description: 'Allusion, fragmentation, and myth in modernist poetry.' },
    { title: 'A Course in English Grammar and Composition', author: 'R.N. Bakshi', subject: 'Academic Writing & Grammar', publisher: 'Orient BlackSwan', edition: '2nd Edition', publicationYear: '2020', totalCopies: 5, description: 'Undergraduate handbook for syntax, academic essays, and formal correspondence.' },
  ],
  'dept-03': [
    { title: 'Calculus', author: 'Howard Anton, Irl Bivens, Stephen Davis', subject: 'Differential & Integral Calculus', publisher: 'Wiley', edition: '11th Edition', publicationYear: '2016', totalCopies: 5, description: 'Limits, differentiation, integration, infinite series, and multivariable calculus.' },
    { title: 'Linear Algebra and Its Applications', author: 'Gilbert Strang', subject: 'Linear Algebra', publisher: 'Cengage Learning', edition: '5th Edition', publicationYear: '2016', totalCopies: 5, description: 'Vector spaces, eigenvalues, orthogonality, and singular value decomposition.' },
    { title: 'Principles of Mathematical Analysis', author: 'Walter Rudin', subject: 'Real Analysis', publisher: 'McGraw-Hill', edition: '3rd Edition', publicationYear: '2013', totalCopies: 4, description: 'Rigorous foundations of metric spaces, continuity, sequences, and Riemann-Stieltjes integration.' },
    { title: 'Topics in Algebra', author: 'I.N. Herstein', subject: 'Abstract Algebra', publisher: 'Wiley', edition: '2nd Edition', publicationYear: '2014', totalCopies: 4, description: 'Group theory, rings, fields, vector spaces, and Galois theory fundamentals.' },
    { title: 'Differential Equations with Applications', author: 'George F. Simmons', subject: 'Ordinary Differential Equations', publisher: 'CRC Press', edition: '3rd Edition', publicationYear: '2017', totalCopies: 4, description: 'First and second-order ODEs, series solutions, and Laplace transforms.' },
    { title: 'Complex Variables and Applications', author: 'James Ward Brown, Ruel V. Churchill', subject: 'Complex Analysis', publisher: 'McGraw-Hill', edition: '9th Edition', publicationYear: '2014', totalCopies: 4, description: 'Analytic functions, contour integration, Cauchy theorem, and residue calculus.' },
    { title: 'Discrete Mathematics and Its Applications', author: 'Kenneth H. Rosen', subject: 'Discrete Mathematics', publisher: 'McGraw-Hill', edition: '8th Edition', publicationYear: '2019', totalCopies: 5, description: 'Logic, proof techniques, combinatorics, graph theory, and recurrence relations.' },
    { title: 'Elementary Number Theory', author: 'David M. Burton', subject: 'Number Theory', publisher: 'McGraw-Hill', edition: '7th Edition', publicationYear: '2011', totalCopies: 3, description: 'Divisibility, congruences, Fermat theorems, and quadratic reciprocity.' },
    { title: 'Numerical Methods for Engineers', author: 'Steven C. Chapra, Raymond P. Canale', subject: 'Numerical Analysis', publisher: 'McGraw-Hill', edition: '7th Edition', publicationYear: '2015', totalCopies: 4, description: 'Root finding, interpolation, numerical differentiation, and matrix solvers.' },
    { title: 'Fundamentals of Mathematical Statistics', author: 'S.C. Gupta, V.K. Kapoor', subject: 'Probability & Statistics', publisher: 'Sultan Chand & Sons', edition: '12th Edition', publicationYear: '2020', totalCopies: 6, description: 'Probability distributions, sampling theory, estimation, and hypothesis testing.' },
    { title: 'Operations Research: An Introduction', author: 'Hamdy A. Taha', subject: 'Operations Research', publisher: 'Pearson', edition: '10th Edition', publicationYear: '2017', totalCopies: 4, description: 'Linear programming, simplex method, transportation, and queuing models.' },
    { title: 'Introduction to Topology and Modern Analysis', author: 'George F. Simmons', subject: 'Topology', publisher: 'McGraw-Hill', edition: 'Reprint', publicationYear: '2014', totalCopies: 3, description: 'Topological spaces, compactness, connectedness, and Banach spaces.' },
    { title: 'Vector Analysis and Cartesian Tensors', author: 'D.E. Bourne, P.C. Kendall', subject: 'Vector Calculus', publisher: 'CRC Press', edition: '3rd Edition', publicationYear: '2015', totalCopies: 3, description: 'Gradient, divergence, curl, Green, Stokes, and Gauss theorems.' },
    { title: 'Graph Theory with Applications', author: 'Narsingh Deo', subject: 'Graph Theory', publisher: 'PHI Learning', edition: 'Reprint', publicationYear: '2016', totalCopies: 4, description: 'Trees, connectivity, planarity, coloring, and network flow algorithms.' },
    { title: 'Partial Differential Equations', author: 'K. Sankara Rao', subject: 'Partial Differential Equations', publisher: 'PHI Learning', edition: '3rd Edition', publicationYear: '2011', totalCopies: 3, description: 'Heat, wave, and Laplace equations solved via Fourier and Green methods.' },
    { title: 'Classical Mechanics', author: 'Herbert Goldstein', subject: 'Mechanics', publisher: 'Pearson', edition: '3rd Edition', publicationYear: '2011', totalCopies: 3, description: 'Lagrangian and Hamiltonian formulations for undergraduate applied mathematics.' },
    { title: 'Introduction to Real Analysis', author: 'Robert G. Bartle, Donald R. Sherbert', subject: 'Real Analysis', publisher: 'Wiley', edition: '4th Edition', publicationYear: '2011', totalCopies: 5, description: 'Step-by-step introduction to sequences, limits, and uniform convergence.' },
    { title: 'Contemporary Abstract Algebra', author: 'Joseph A. Gallian', subject: 'Abstract Algebra', publisher: 'Cengage Learning', edition: '9th Edition', publicationYear: '2017', totalCopies: 4, description: 'Permutation groups, cosets, homomorphisms, and polynomial rings.' },
    { title: 'Transforms and Partial Differential Equations', author: 'T. Veerarajan', subject: 'Fourier & Laplace Transforms', publisher: 'McGraw-Hill', edition: '3rd Edition', publicationYear: '2016', totalCopies: 4, description: 'Fourier series, Z-transforms, and boundary value problems.' },
    { title: 'Higher Engineering Mathematics', author: 'B.S. Grewal', subject: 'Applied Mathematics', publisher: 'Khanna Publishers', edition: '44th Edition', publicationYear: '2018', totalCopies: 5, description: 'Comprehensive applied mathematics reference with worked problem sets.' },
  ],
  'dept-04': [
    { title: 'Corporate Accounting and Financial Reporting', author: 'T.S. Reddy, A. Murthy', subject: 'Corporate Accounting', publisher: 'Margham Publications', edition: 'Revised Edition', publicationYear: '2021', totalCopies: 6, description: 'Company accounts, share valuation, amalgamation, and final balance sheets.' },
    { title: 'Financial Accounting', author: 'R.L. Gupta, V.K. Gupta', subject: 'Financial Accounting', publisher: 'Sultan Chand & Sons', edition: '14th Edition', publicationYear: '2020', totalCopies: 5, description: 'Double-entry bookkeeping, depreciation, partnership, and consignment accounts.' },
    { title: 'Cost Accounting: Principles and Practice', author: 'S.P. Jain, K.L. Narang', subject: 'Cost Accounting', publisher: 'Kalyani Publishers', edition: '25th Edition', publicationYear: '2019', totalCopies: 5, description: 'Material costing, labor overheads, process costing, and marginal budgeting.' },
    { title: 'Management Accounting', author: 'M.Y. Khan, P.K. Jain', subject: 'Management Accounting', publisher: 'McGraw-Hill', edition: '8th Edition', publicationYear: '2021', totalCopies: 4, description: 'Ratio analysis, cash flow statements, standard costing, and variance analysis.' },
    { title: 'Income Tax Law and Practice', author: 'V.P. Gaur, D.B. Narang', subject: 'Direct Taxation', publisher: 'Kalyani Publishers', edition: 'Updated Assessment Edition', publicationYear: '2023', totalCopies: 5, description: 'Computation of taxable income under salary, house property, business, and capital gains.' },
    { title: 'Indirect Taxes: GST and Customs Law', author: 'V.S. Datey', subject: 'Goods & Services Tax', publisher: 'Taxmann Publications', edition: '10th Edition', publicationYear: '2023', totalCopies: 4, description: 'Input tax credit, GST registration, valuation rules, and return filing.' },
    { title: 'Mercantile Law and Business Regulations', author: 'N.D. Kapoor', subject: 'Business Law', publisher: 'Sultan Chand & Sons', edition: '38th Edition', publicationYear: '2021', totalCopies: 5, description: 'Indian Contract Act, Sale of Goods Act, Negotiable Instruments, and Consumer Protection.' },
    { title: 'Company Law and Secretarial Practice', author: 'Avtar Singh', subject: 'Corporate Law', publisher: 'Eastern Book Company', edition: '17th Edition', publicationYear: '2020', totalCopies: 4, description: 'Formation of companies, board governance, meetings, and winding up procedures.' },
    { title: 'Practical Auditing', author: 'B.N. Tandon, S. Sudharsanam', subject: 'Auditing', publisher: 'S. Chand Publishing', edition: '14th Edition', publicationYear: '2019', totalCopies: 4, description: 'Internal control, vouching, verification of assets, and statutory audit reports.' },
    { title: 'Business Economics', author: 'D.M. Mithani', subject: 'Managerial Economics', publisher: 'Himalaya Publishing House', edition: 'Revised', publicationYear: '2020', totalCopies: 4, description: 'Demand forecasting, production theory, market structures, and pricing.' },
    { title: 'Business Statistics', author: 'S.P. Gupta, M.P. Gupta', subject: 'Commercial Statistics', publisher: 'Sultan Chand & Sons', edition: '19th Edition', publicationYear: '2020', totalCopies: 5, description: 'Measures of central tendency, correlation, regression, and index numbers.' },
    { title: 'Entrepreneurship Development', author: 'S.S. Khanka', subject: 'Entrepreneurship', publisher: 'S. Chand Publishing', edition: 'Revised Edition', publicationYear: '2019', totalCopies: 4, description: 'Venture ideation, MSME project appraisal, and institutional support schemes.' },
    { title: 'Marketing Management', author: 'Philip Kotler, Kevin Lane Keller', subject: 'Marketing', publisher: 'Pearson', edition: '16th Edition', publicationYear: '2022', totalCopies: 4, description: 'Consumer value, branding, segmentation, pricing, and digital channels.' },
    { title: 'Financial Management: Theory and Practice', author: 'Prasanna Chandra', subject: 'Corporate Finance', publisher: 'McGraw-Hill', edition: '10th Edition', publicationYear: '2019', totalCopies: 4, description: 'Capital budgeting, cost of capital, dividend policy, and working capital.' },
    { title: 'Indian Financial System', author: 'Bharati V. Pathak', subject: 'Financial Markets', publisher: 'Pearson', edition: '5th Edition', publicationYear: '2018', totalCopies: 3, description: 'Money markets, capital markets, SEBI regulation, and mutual funds.' },
    { title: 'Advanced Accountancy Vol. I', author: 'M.C. Shukla, T.S. Grewal, S.C. Gupta', subject: 'Advanced Accounting', publisher: 'S. Chand Publishing', edition: '19th Edition', publicationYear: '2020', totalCopies: 4, description: 'Branch accounts, hire purchase, departmental accounting, and insolvency.' },
    { title: 'Business Communication', author: 'Urmila Rai, S.M. Rai', subject: 'Corporate Communication', publisher: 'Himalaya Publishing House', edition: '11th Edition', publicationYear: '2019', totalCopies: 3, description: 'Commercial correspondence, meeting minutes, and corporate reporting.' },
    { title: 'E-Commerce and Digital Business', author: 'P.T. Joseph', subject: 'Digital Commerce', publisher: 'PHI Learning', edition: '6th Edition', publicationYear: '2019', totalCopies: 3, description: 'Online payment gateways, B2B models, and digital consumer security.' },
    { title: 'International Trade and Finance', author: 'Francis Cherunilam', subject: 'International Trade', publisher: 'Himalaya Publishing House', edition: '6th Edition', publicationYear: '2020', totalCopies: 3, description: 'Balance of payments, EXIM documentation, and WTO frameworks.' },
    { title: 'Human Resource Management', author: 'K. Aswathappa', subject: 'Personnel & HR Management', publisher: 'McGraw-Hill', edition: '9th Edition', publicationYear: '2021', totalCopies: 4, description: 'Recruitment, training, performance appraisal, and industrial relations.' },
  ],
  'dept-05': [
    { title: 'Lehninger Principles of Biochemistry', author: 'David L. Nelson, Michael M. Cox', subject: 'Core Biochemistry', publisher: 'Macmillan Learning', edition: '8th Edition', publicationYear: '2021', totalCopies: 5, description: 'Biomolecules, bioenergetics, enzyme kinetics, and integrated metabolism.' },
    { title: 'Biochemistry', author: 'U. Satyanarayana, U. Chakrapani', subject: 'Medical & General Biochemistry', publisher: 'Elsevier', edition: '6th Edition', publicationYear: '2021', totalCopies: 6, description: 'Clear undergraduate presentation of carbohydrates, lipids, proteins, and clinical correlations.' },
    { title: 'Harper Illustrated Biochemistry', author: 'Victor W. Rodwell, David A. Bender', subject: 'Clinical Biochemistry', publisher: 'McGraw-Hill', edition: '31st Edition', publicationYear: '2018', totalCopies: 4, description: 'Molecular basis of disease, hormones, and metabolic pathways.' },
    { title: 'Biochemistry (Stryer)', author: 'Jeremy M. Berg, John L. Tymoczko', subject: 'Molecular Biochemistry', publisher: 'W.H. Freeman', edition: '9th Edition', publicationYear: '2019', totalCopies: 4, description: 'Protein folding, enzyme catalysis, signal transduction, and gene regulation.' },
    { title: 'Fundamentals of Enzymology', author: 'Nicholas C. Price, Lewis Stevens', subject: 'Enzymology', publisher: 'Oxford University Press', edition: '3rd Edition', publicationYear: '2012', totalCopies: 3, description: 'Enzyme purification, kinetics, inhibition mechanisms, and allosteric control.' },
    { title: 'Principles and Techniques of Biochemistry and Molecular Biology', author: 'Keith Wilson, John Walker', subject: 'Analytical Techniques', publisher: 'Cambridge University Press', edition: '8th Edition', publicationYear: '2018', totalCopies: 4, description: 'Chromatography, electrophoresis, spectroscopy, and centrifugation lab methods.' },
    { title: 'Textbook of Medical Laboratory Technology', author: 'Praful B. Godkar, Darshan P. Godkar', subject: 'Clinical Diagnostics', publisher: 'Bhalani Publishing', edition: '3rd Edition', publicationYear: '2014', totalCopies: 4, description: 'Hematology, urinalysis, liver function tests, and diagnostic enzymology.' },
    { title: 'Molecular Biology of the Cell', author: 'Bruce Alberts', subject: 'Cell Biology', publisher: 'W.W. Norton', edition: '6th Edition', publicationYear: '2015', totalCopies: 3, description: 'Cellular membranes, organelle transport, signaling, and cell cycle control.' },
    { title: 'Kuby Immunology', author: 'Jenni Punt, Sharon Stranford', subject: 'Immunology', publisher: 'Macmillan Learning', edition: '8th Edition', publicationYear: '2019', totalCopies: 4, description: 'Innate and adaptive immunity, antibodies, MHC, and hypersensitivity.' },
    { title: 'Introductory Practical Biochemistry', author: 'S.K. Sawhney, Randhir Singh', subject: 'Biochemistry Lab Manual', publisher: 'Narosa Publishing', edition: '2nd Edition', publicationYear: '2015', totalCopies: 5, description: 'Qualitative and quantitative assays for undergraduate biochemistry laboratories.' },
    { title: 'Biophysical Chemistry: Principles and Techniques', author: 'Avinash Upadhyay, Kakoli Upadhyay', subject: 'Biophysical Chemistry', publisher: 'Himalaya Publishing House', edition: '4th Edition', publicationYear: '2016', totalCopies: 4, description: 'pH buffers, thermodynamics, X-ray diffraction, and NMR in biology.' },
    { title: 'Voet Fundamentals of Biochemistry', author: 'Donald Voet, Judith G. Voet', subject: 'Structural Biochemistry', publisher: 'Wiley', edition: '5th Edition', publicationYear: '2016', totalCopies: 3, description: 'Quantitative structural biology of nucleic acids, proteins, and membranes.' },
    { title: 'Clinical Chemistry: Principles, Techniques, and Correlations', author: 'Michael L. Bishop', subject: 'Clinical Chemistry', publisher: 'Wolters Kluwer', edition: '8th Edition', publicationYear: '2018', totalCopies: 3, description: 'Electrolytes, blood gases, renal function, and therapeutic drug monitoring.' },
    { title: 'Plant Biochemistry', author: 'Hans-Walter Heldt, Birgit Piechulla', subject: 'Plant Metabolism', publisher: 'Academic Press', edition: '5th Edition', publicationYear: '2021', totalCopies: 3, description: 'Photosynthesis, nitrogen fixation, and secondary plant metabolites.' },
    { title: 'Textbook of Microbiology', author: 'R. Ananthanarayan, C.K.J. Paniker', subject: 'Microbiology', publisher: 'Universities Press', edition: '10th Edition', publicationYear: '2017', totalCopies: 4, description: 'Bacteriology, virology, mycology, and host-pathogen biochemistry.' },
    { title: 'Essential Endocrinology and Metabolism', author: 'David G. Gardner', subject: 'Endocrinology', publisher: 'McGraw-Hill', edition: '6th Edition', publicationYear: '2018', totalCopies: 3, description: 'Hormone synthesis, receptor signaling, and endocrine disorders.' },
    { title: 'Outlines of Biochemistry', author: 'Eric E. Conn, Paul K. Stumpf', subject: 'General Biochemistry', publisher: 'Wiley', edition: '5th Edition', publicationYear: '2014', totalCopies: 4, description: 'Concise core concepts of carbohydrate, amino acid, and nucleic acid metabolism.' },
    { title: 'Genetics: A Conceptual Approach', author: 'Benjamin A. Pierce', subject: 'Biochemical Genetics', publisher: 'W.H. Freeman', edition: '7th Edition', publicationYear: '2020', totalCopies: 3, description: 'DNA replication, transcription, translation, and genetic regulation.' },
    { title: 'Toxicology: Principles and Methods', author: 'P.L. Williams', subject: 'Biochemical Toxicology', publisher: 'Wiley', edition: '2nd Edition', publicationYear: '2015', totalCopies: 2, description: 'Xenobiotic metabolism, oxidative stress, and cellular detox pathways.' },
    { title: 'Bioenergetics and Biological Oxidation', author: 'David G. Nicholls', subject: 'Bioenergetics', publisher: 'Academic Press', edition: '4th Edition', publicationYear: '2013', totalCopies: 3, description: 'Chemiosmotic coupling, electron transport chains, and ATP synthesis.' },
  ],
  'dept-06': [
    { title: 'Python Programming: Using Problem Solving Approach', author: 'Reema Thareja', subject: 'Python Programming', publisher: 'Oxford University Press', edition: '2nd Edition', publicationYear: '2019', totalCopies: 6, description: 'Structured Python fundamentals, functions, files, OOP, and data structures.' },
    { title: 'Data Structures Using C', author: 'Reema Thareja', subject: 'Data Structures', publisher: 'Oxford University Press', edition: '2nd Edition', publicationYear: '2014', totalCopies: 5, description: 'Arrays, linked lists, stacks, queues, trees, sorting, and graph traversal in C.' },
    { title: 'Introduction to Algorithms', author: 'Thomas H. Cormen, Charles E. Leiserson', subject: 'Algorithms', publisher: 'MIT Press', edition: '4th Edition', publicationYear: '2022', totalCopies: 5, description: 'Asymptotic complexity, divide-and-conquer, dynamic programming, and graph algorithms.' },
    { title: 'Operating System Concepts', author: 'Abraham Silberschatz, Peter B. Galvin', subject: 'Operating Systems', publisher: 'Wiley', edition: '10th Edition', publicationYear: '2018', totalCopies: 5, description: 'Processes, CPU scheduling, deadlocks, virtual memory, and file systems.' },
    { title: 'Database System Concepts', author: 'Abraham Silberschatz, Henry F. Korth', subject: 'Database Management Systems', publisher: 'McGraw-Hill', edition: '7th Edition', publicationYear: '2019', totalCopies: 5, description: 'Relational algebra, SQL, normalization, transactions, and indexing.' },
    { title: 'Computer System Architecture', author: 'M. Morris Mano', subject: 'Computer Architecture', publisher: 'Pearson', edition: '3rd Edition', publicationYear: '2017', totalCopies: 4, description: 'Digital logic, register transfer, microprogrammed control, and pipelining.' },
    { title: 'Programming in ANSI C', author: 'E. Balagurusamy', subject: 'C Programming', publisher: 'McGraw-Hill', edition: '8th Edition', publicationYear: '2019', totalCopies: 6, description: 'Foundational C syntax, pointers, structures, and dynamic memory allocation.' },
    { title: 'Object-Oriented Programming with C++', author: 'E. Balagurusamy', subject: 'C++ & OOP', publisher: 'McGraw-Hill', edition: '8th Edition', publicationYear: '2020', totalCopies: 5, description: 'Classes, inheritance, polymorphism, templates, and exception handling.' },
    { title: 'Java: The Complete Reference', author: 'Herbert Schildt', subject: 'Java Programming', publisher: 'McGraw-Hill', edition: '12th Edition', publicationYear: '2021', totalCopies: 5, description: 'Core Java language, collections framework, streams, concurrency, and Swing.' },
    { title: 'Software Engineering: A Practitioner Approach', author: 'Roger S. Pressman, Bruce R. Maxim', subject: 'Software Engineering', publisher: 'McGraw-Hill', edition: '9th Edition', publicationYear: '2020', totalCopies: 4, description: 'Agile process models, requirements engineering, architecture, and testing.' },
    { title: 'Compilers: Principles, Techniques, and Tools', author: 'Alfred V. Aho, Monica S. Lam', subject: 'Compiler Design', publisher: 'Pearson', edition: '2nd Edition', publicationYear: '2014', totalCopies: 3, description: 'Lexical analysis, LL/LR parsing, syntax-directed translation, and code generation.' },
    { title: 'Automata and Computability Theory', author: 'Michael Sipser', subject: 'Theory of Computation', publisher: 'Cengage Learning', edition: '3rd Edition', publicationYear: '2013', totalCopies: 4, description: 'Finite automata, context-free grammars, Turing machines, and NP-completeness.' },
    { title: 'Computer Graphics: C Version', author: 'Donald Hearn, M. Pauline Baker', subject: 'Computer Graphics', publisher: 'Pearson', edition: '2nd Edition', publicationYear: '2014', totalCopies: 3, description: 'Scan conversion, 2D/3D transformations, clipping, and shading models.' },
    { title: 'Microprocessor Architecture, Programming, and Applications with 8085', author: 'Ramesh Gaonkar', subject: 'Microprocessors', publisher: 'Penram International', edition: '6th Edition', publicationYear: '2013', totalCopies: 4, description: 'Assembly programming, timing diagrams, interrupts, and peripheral interfacing.' },
    { title: 'Digital Logic and Computer Design', author: 'M. Morris Mano', subject: 'Digital Electronics', publisher: 'Pearson', edition: 'Reprint', publicationYear: '2016', totalCopies: 4, description: 'Boolean algebra, Karnaugh maps, flip-flops, counters, and sequential circuits.' },
    { title: 'Clean Code: A Handbook of Agile Software Craftsmanship', author: 'Robert C. Martin', subject: 'Software Craftsmanship', publisher: 'Pearson', edition: '1st Edition', publicationYear: '2008', totalCopies: 3, description: 'Readable naming, refactoring, modular functions, and unit testing habits.' },
    { title: 'Unix Concepts and Applications', author: 'Sumitabha Das', subject: 'Unix & Linux Systems', publisher: 'McGraw-Hill', edition: '4th Edition', publicationYear: '2017', totalCopies: 4, description: 'Shell commands, filters, regular expressions, awk, and shell scripting.' },
    { title: 'Design Patterns: Elements of Reusable Object-Oriented Software', author: 'Erich Gamma, Richard Helm', subject: 'Software Architecture', publisher: 'Addison-Wesley', edition: 'Classic', publicationYear: '2015', totalCopies: 3, description: 'Creational, structural, and behavioral patterns for object-oriented design.' },
    { title: 'Fundamentals of Database Systems', author: 'Ramez Elmasri, Shamkant B. Navathe', subject: 'Database Engineering', publisher: 'Pearson', edition: '7th Edition', publicationYear: '2016', totalCopies: 4, description: 'ER modeling, query optimization, concurrency control, and NoSQL overview.' },
    { title: 'Computer Organization and Design', author: 'David A. Patterson, John L. Hennessy', subject: 'Computer Organization', publisher: 'Morgan Kaufmann', edition: '6th Edition', publicationYear: '2020', totalCopies: 4, description: 'RISC instruction sets, pipeline hazards, cache hierarchy, and parallelism.' },
  ],
  'dept-07': [
    { title: 'Principles of Management', author: 'Harold Koontz, Heinz Weihrich', subject: 'Management Principles', publisher: 'McGraw-Hill', edition: '11th Edition', publicationYear: '2020', totalCopies: 5, description: 'Planning, organizing, staffing, leading, and controlling in modern enterprises.' },
    { title: 'Organizational Behavior', author: 'Stephen P. Robbins, Timothy A. Judge', subject: 'Organizational Behavior', publisher: 'Pearson', edition: '18th Edition', publicationYear: '2019', totalCopies: 5, description: 'Motivation, leadership, group dynamics, conflict resolution, and culture.' },
    { title: 'Principles of Marketing', author: 'Philip Kotler, Gary Armstrong', subject: 'Marketing Principles', publisher: 'Pearson', edition: '18th Edition', publicationYear: '2021', totalCopies: 4, description: 'Customer segmentation, product lifecycle, pricing strategies, and promotion.' },
    { title: 'Strategic Management: Concepts and Cases', author: 'Fred R. David', subject: 'Strategic Management', publisher: 'Pearson', edition: '17th Edition', publicationYear: '2020', totalCopies: 4, description: 'Competitive advantage, SWOT matrices, and corporate strategy execution.' },
    { title: 'Operations and Supply Chain Management', author: 'Richard B. Chase, Ravi Shankar', subject: 'Operations Management', publisher: 'McGraw-Hill', edition: '15th Edition', publicationYear: '2018', totalCopies: 4, description: 'Facility layout, lean inventory, Six Sigma quality, and logistics.' },
    { title: 'Business Research Methods', author: 'Donald R. Cooper, Pamela S. Schindler', subject: 'Research Methodology', publisher: 'McGraw-Hill', edition: '12th Edition', publicationYear: '2014', totalCopies: 4, description: 'Questionnaire design, sampling techniques, and multivariate business analysis.' },
    { title: 'Managerial Economics', author: 'Geetika, Piyali Ghosh', subject: 'Business Economics', publisher: 'McGraw-Hill', edition: '3rd Edition', publicationYear: '2018', totalCopies: 4, description: 'Elasticity, cost analysis, game theory, and macroeconomic policy for managers.' },
    { title: 'Human Resource Management', author: 'Gary Dessler, Biju Varkkey', subject: 'HR Management', publisher: 'Pearson', edition: '16th Edition', publicationYear: '2020', totalCopies: 4, description: 'Job analysis, talent acquisition, compensation, and labor relations.' },
    { title: 'Consumer Behavior', author: 'Leon G. Schiffman, Joseph Wisenblit', subject: 'Consumer Psychology', publisher: 'Pearson', edition: '12th Edition', publicationYear: '2019', totalCopies: 3, description: 'Decision-making models, attitude formation, and digital purchasing behavior.' },
    { title: 'Financial Accounting for Managers', author: 'T.P. Ghosh', subject: 'Managerial Accounting', publisher: 'Taxmann Publications', edition: '6th Edition', publicationYear: '2020', totalCopies: 4, description: 'Interpreting income statements, balance sheets, and cash flows.' },
    { title: 'Business Ethics and Corporate Governance', author: 'A.C. Fernando', subject: 'Corporate Governance', publisher: 'Pearson', edition: '3rd Edition', publicationYear: '2018', totalCopies: 3, description: 'Ethical frameworks, CSR mandates, and board accountability.' },
    { title: 'International Business: Competing in the Global Marketplace', author: 'Charles W.L. Hill', subject: 'Global Business', publisher: 'McGraw-Hill', edition: '13th Edition', publicationYear: '2021', totalCopies: 3, description: 'Cross-cultural management, foreign exchange, and global entry strategies.' },
    { title: 'Retail Management', author: 'Barry Berman, Joel R. Evans', subject: 'Retail Operations', publisher: 'Pearson', edition: '13th Edition', publicationYear: '2018', totalCopies: 3, description: 'Store location, merchandising, omnichannel retail, and pricing.' },
    { title: 'Project Management: A Managerial Approach', author: 'Jack R. Meredith, Samuel J. Mantel', subject: 'Project Management', publisher: 'Wiley', edition: '10th Edition', publicationYear: '2018', totalCopies: 3, description: 'PERT/CPM scheduling, risk assessment, and agile project tracking.' },
    { title: 'Advertising and Integrated Brand Promotion', author: 'Thomas C. O Guinn', subject: 'Brand Communication', publisher: 'Cengage Learning', edition: '8th Edition', publicationYear: '2019', totalCopies: 3, description: 'Media planning, creative briefs, and digital campaign metrics.' },
    { title: 'Services Marketing: People, Technology, Strategy', author: 'Jochen Wirtz, Christopher Lovelock', subject: 'Services Marketing', publisher: 'World Scientific', edition: '9th Edition', publicationYear: '2021', totalCopies: 3, description: 'Service quality gaps, customer experience blueprinting, and capacity planning.' },
    { title: 'Business Law for Management', author: 'K.R. Bulchandani', subject: 'Commercial Law', publisher: 'Himalaya Publishing House', edition: '9th Edition', publicationYear: '2019', totalCopies: 4, description: 'Contracts, intellectual property, cyber laws, and labor statutes.' },
    { title: 'Total Quality Management', author: 'Dale H. Besterfield', subject: 'Quality Systems', publisher: 'Pearson', edition: '5th Edition', publicationYear: '2018', totalCopies: 3, description: 'Kaizen, ISO 9001 standards, statistical process control, and benchmarking.' },
    { title: 'Digital Marketing: Strategy, Implementation and Practice', author: 'Dave Chaffey, Fiona Ellis-Chadwick', subject: 'Digital Marketing', publisher: 'Pearson', edition: '8th Edition', publicationYear: '2022', totalCopies: 4, description: 'SEO, social media analytics, conversion optimization, and CRM.' },
    { title: 'Quantitative Techniques for Management', author: 'N.D. Vohra', subject: 'Business Analytics', publisher: 'McGraw-Hill', edition: '6th Edition', publicationYear: '2021', totalCopies: 4, description: 'Decision trees, linear optimization, and forecasting for BBA students.' },
  ],
  'dept-08': [
    { title: 'Computer Networks', author: 'Andrew S. Tanenbaum, David J. Wetherall', subject: 'Computer Networking', publisher: 'Pearson', edition: '6th Edition', publicationYear: '2021', totalCopies: 5, description: 'OSI and TCP/IP layers, routing algorithms, congestion control, and wireless protocols.' },
    { title: 'Data Communications and Networking', author: 'Behrouz A. Forouzan', subject: 'Data Communications', publisher: 'McGraw-Hill', edition: '6th Edition', publicationYear: '2022', totalCopies: 5, description: 'Physical layer signaling, switching, Ethernet, IPv6, and transport protocols.' },
    { title: 'Computer Networking: A Top-Down Approach', author: 'James F. Kurose, Keith W. Ross', subject: 'Internet Protocols', publisher: 'Pearson', edition: '8th Edition', publicationYear: '2021', totalCopies: 4, description: 'HTTP, DNS, TCP/UDP socket programming, and software-defined networking.' },
    { title: 'Cryptography and Network Security', author: 'William Stallings', subject: 'Cybersecurity', publisher: 'Pearson', edition: '8th Edition', publicationYear: '2020', totalCopies: 5, description: 'AES, RSA, TLS certificates, digital signatures, and firewall design.' },
    { title: 'Cloud Computing: Concepts, Technology & Architecture', author: 'Thomas Erl, Ricardo Puttini', subject: 'Cloud Computing', publisher: 'Pearson', edition: '1st Edition', publicationYear: '2013', totalCopies: 4, description: 'IaaS/PaaS/SaaS architecture, virtualization, containers, and SLA management.' },
    { title: 'Internet of Things: Architecture and Design Principles', author: 'Raj Kamal', subject: 'Internet of Things', publisher: 'McGraw-Hill', edition: '2nd Edition', publicationYear: '2022', totalCopies: 4, description: 'Sensors, MQTT/CoAP protocols, edge gateways, and smart campus IoT systems.' },
    { title: 'Web Technologies: HTML, CSS, JavaScript, XML, PHP', author: 'Uttam K. Roy', subject: 'Web Development', publisher: 'Oxford University Press', edition: 'Revised Edition', publicationYear: '2016', totalCopies: 4, description: 'Full-stack web markup, DOM scripting, AJAX, and server-side processing.' },
    { title: 'Designing Data-Intensive Applications', author: 'Martin Kleppmann', subject: 'Distributed Systems', publisher: 'O Reilly Media', edition: '1st Edition', publicationYear: '2017', totalCopies: 3, description: 'Replication, partitioning, consensus, and stream processing fundamentals.' },
    { title: 'Linux Administration: A Beginner Guide', author: 'Wale Soyinka', subject: 'System Administration', publisher: 'McGraw-Hill', edition: '8th Edition', publicationYear: '2020', totalCopies: 4, description: 'User permissions, systemd services, firewalls, DNS, and server hardening.' },
    { title: 'Ethical Hacking and Penetration Testing Guide', author: 'Rafay Baloch', subject: 'Information Security', publisher: 'CRC Press', edition: '2nd Edition', publicationYear: '2017', totalCopies: 3, description: 'Vulnerability assessment, OWASP web security, and defensive auditing.' },
    { title: 'Mobile Computing', author: 'Asoke K. Talukder, Roopa R. Yavagal', subject: 'Mobile & Wireless Systems', publisher: 'McGraw-Hill', edition: '2nd Edition', publicationYear: '2014', totalCopies: 3, description: 'Cellular architectures, GSM/LTE, mobile IP, and handheld computing.' },
    { title: 'Software Testing: Principles and Practices', author: 'Srinivasan Desikan, Gopalaswamy Ramesh', subject: 'Quality Assurance', publisher: 'Pearson', edition: '1st Edition', publicationYear: '2014', totalCopies: 4, description: 'Black-box, white-box, integration, and automated regression testing.' },
    { title: 'Information Storage and Management', author: 'Somasundaram Gnanasundaram', subject: 'Storage & Infrastructure', publisher: 'Wiley', edition: '2nd Edition', publicationYear: '2012', totalCopies: 3, description: 'SAN, NAS, RAID architectures, backup recovery, and cloud object storage.' },
    { title: 'Human-Computer Interaction', author: 'Alan Dix, Janet Finlay', subject: 'UI/UX & Usability', publisher: 'Pearson', edition: '3rd Edition', publicationYear: '2014', totalCopies: 3, description: 'Interaction design principles, usability heuristics, and accessibility.' },
    { title: 'TCP/IP Protocol Suite', author: 'Behrouz A. Forouzan', subject: 'Network Engineering', publisher: 'McGraw-Hill', edition: '4th Edition', publicationYear: '2017', totalCopies: 4, description: 'Packet formats, ARP, ICMP, BGP routing, and socket internals.' },
    { title: 'Kubernetes and Docker Containers', author: 'Nigel Poulton', subject: 'DevOps & Containers', publisher: 'Packt / Independently Published', edition: 'Updated Edition', publicationYear: '2022', totalCopies: 3, description: 'Container images, pods, deployments, and cloud-native orchestration.' },
    { title: 'E-Governance and IT Policy', author: 'C.S.R. Prabhu', subject: 'Enterprise IT Systems', publisher: 'PHI Learning', edition: '2nd Edition', publicationYear: '2015', totalCopies: 2, description: 'Public digital infrastructure, data standards, and service delivery.' },
    { title: 'Semantic Web and Linked Data', author: 'Dean Allemang, James Hendler', subject: 'Web Knowledge Graphs', publisher: 'Morgan Kaufmann', edition: '3rd Edition', publicationYear: '2020', totalCopies: 2, description: 'RDF, OWL ontologies, and SPARQL querying for structured web data.' },
    { title: 'Network Security Essentials', author: 'William Stallings', subject: 'Network Defense', publisher: 'Pearson', edition: '6th Edition', publicationYear: '2017', totalCopies: 4, description: 'Authentication protocols, IPsec, wireless security, and intrusion detection.' },
    { title: 'Distributed Operating Systems', author: 'Andrew S. Tanenbaum', subject: 'Distributed Computing', publisher: 'Pearson', edition: 'Reprint', publicationYear: '2016', totalCopies: 3, description: 'Clock synchronization, mutual exclusion, RPC, and distributed file systems.' },
  ],
  'dept-09': [
    { title: 'Core Java Volume I: Fundamentals', author: 'Cay S. Horstmann', subject: 'Java Application Development', publisher: 'Pearson', edition: '12th Edition', publicationYear: '2022', totalCopies: 5, description: 'Objects, interfaces, lambda expressions, generics, and exception handling in Java.' },
    { title: 'Learning Web Design', author: 'Jennifer Niederst Robbins', subject: 'Frontend Web Design', publisher: 'O Reilly Media', edition: '5th Edition', publicationYear: '2018', totalCopies: 4, description: 'HTML5 semantics, responsive CSS Grid/Flexbox, and JavaScript foundations.' },
    { title: 'Eloquent JavaScript', author: 'Marijn Haverbeke', subject: 'JavaScript Programming', publisher: 'No Starch Press', edition: '4th Edition', publicationYear: '2024', totalCopies: 4, description: 'Modern JavaScript functions, closures, asynchronous promises, and Node.js.' },
    { title: 'SQL Queries for Mere Mortals', author: 'John L. Viescas', subject: 'Relational Databases & SQL', publisher: 'Addison-Wesley', edition: '4th Edition', publicationYear: '2018', totalCopies: 4, description: 'Practical joins, subqueries, grouping, and views for relational databases.' },
    { title: 'Android Programming: The Big Nerd Ranch Guide', author: 'Bill Phillips, Chris Stewart', subject: 'Mobile App Development', publisher: 'Pearson', edition: '5th Edition', publicationYear: '2022', totalCopies: 3, description: 'Activities, fragments, RecyclerView, persistence, and network APIs.' },
    { title: 'PHP & MySQL: Server-side Web Development', author: 'Jon Duckett', subject: 'Web Backend Programming', publisher: 'Wiley', edition: '1st Edition', publicationYear: '2022', totalCopies: 4, description: 'Database-backed dynamic web applications, sessions, and secure form handling.' },
    { title: 'Pro C# 10 with .NET 6', author: 'Andrew Troelsen, Phil Japikse', subject: '.NET & C# Applications', publisher: 'Apress', edition: '11th Edition', publicationYear: '2022', totalCopies: 3, description: 'Object-oriented C#, LINQ, Entity Framework, and ASP.NET web services.' },
    { title: 'Head First Design Patterns', author: 'Eric Freeman, Elisabeth Robson', subject: 'Software Design', publisher: 'O Reilly Media', edition: '2nd Edition', publicationYear: '2020', totalCopies: 4, description: 'Illustrated guide to maintainable object-oriented application architecture.' },
    { title: 'Python Crash Course', author: 'Eric Matthes', subject: 'Python Applications', publisher: 'No Starch Press', edition: '3rd Edition', publicationYear: '2023', totalCopies: 5, description: 'Hands-on Python projects covering testing, data visualization, and web apps.' },
    { title: 'Data Structures and Algorithms Made Easy', author: 'Narasimha Karumanchi', subject: 'Problem Solving & Coding', publisher: 'CareerMonk', edition: '5th Edition', publicationYear: '2017', totalCopies: 5, description: 'Recursion, trees, heaps, hashing, and interview coding problems.' },
    { title: 'Visual Basic .NET Programming', author: 'Steven Holzner', subject: 'Desktop Application Dev', publisher: 'Dreamtech Press', edition: 'Black Book', publicationYear: '2015', totalCopies: 3, description: 'Windows Forms controls, ADO.NET connectivity, and event-driven programming.' },
    { title: 'Management Information Systems', author: 'Kenneth C. Laudon, Jane P. Laudon', subject: 'Information Systems', publisher: 'Pearson', edition: '17th Edition', publicationYear: '2022', totalCopies: 4, description: 'Enterprise software, ERP integration, decision support, and digital firms.' },
    { title: 'Fundamentals of Multimedia', author: 'Ze-Nian Li, Mark S. Drew', subject: 'Multimedia Systems', publisher: 'Springer', edition: '3rd Edition', publicationYear: '2021', totalCopies: 3, description: 'Digital audio, JPEG/MPEG compression, animation, and streaming media.' },
    { title: 'Software Project Management', author: 'Bob Hughes, Mike Cotterell', subject: 'Project Planning', publisher: 'McGraw-Hill', edition: '6th Edition', publicationYear: '2017', totalCopies: 4, description: 'Effort estimation, risk control, scheduling, and team coordination.' },
    { title: 'Learning React', author: 'Alex Banks, Eve Porcello', subject: 'Modern Web UI', publisher: 'O Reilly Media', edition: '2nd Edition', publicationYear: '2020', totalCopies: 3, description: 'Component state, React Hooks, routing, and TypeScript integration.' },
    { title: 'Database Management Systems', author: 'Raghu Ramakrishnan, Johannes Gehrke', subject: 'Database Internals', publisher: 'McGraw-Hill', edition: '3rd Edition', publicationYear: '2014', totalCopies: 4, description: 'B+ trees, relational design, ACID transactions, and crash recovery.' },
    { title: 'Computer Fundamentals', author: 'Pradeep K. Sinha, Priti Sinha', subject: 'Computing Foundations', publisher: 'BPB Publications', edition: '8th Edition', publicationYear: '2020', totalCopies: 5, description: 'Number systems, memory hierarchy, input/output devices, and OS basics.' },
    { title: 'Mastering Git and Version Control', author: 'Scott Chacon, Ben Straub', subject: 'Developer Tooling', publisher: 'Apress', edition: '2nd Edition', publicationYear: '2014', totalCopies: 3, description: 'Branching, merging, rebasing, and collaborative Git workflows.' },
    { title: 'System Analysis and Design', author: 'Kenneth E. Kendall, Julie E. Kendall', subject: 'Systems Design', publisher: 'Pearson', edition: '10th Edition', publicationYear: '2019', totalCopies: 4, description: 'DFDs, use-case modeling, UI prototyping, and feasibility studies.' },
    { title: 'Introduction to Cyber Forensics', author: 'Bill Nelson, Amelia Phillips', subject: 'Digital Forensics', publisher: 'Cengage Learning', edition: '6th Edition', publicationYear: '2018', totalCopies: 3, description: 'Evidence acquisition, file system recovery, and forensic reporting.' },
  ],
  'dept-10': [
    { title: 'TallyPrime with GST: Complete Accounting Guide', author: 'A.K. Nadhani', subject: 'Computerized Accounting', publisher: 'BPB Publications', edition: 'Updated Edition', publicationYear: '2022', totalCopies: 6, description: 'Ledger creation, vouchers, inventory, payroll, and GST filing in TallyPrime.' },
    { title: 'Office Automation and Spreadsheet Modeling', author: 'Sanjay Saxena', subject: 'Business Computing', publisher: 'Vikas Publishing', edition: '4th Edition', publicationYear: '2019', totalCopies: 5, description: 'Excel formulas, pivot tables, financial functions, and macro workflows.' },
    { title: 'Enterprise Resource Planning (ERP)', author: 'Alexis Leon', subject: 'Enterprise Systems', publisher: 'McGraw-Hill', edition: '4th Edition', publicationYear: '2019', totalCopies: 4, description: 'SAP/Oracle ERP modules for finance, supply chain, and HR integration.' },
    { title: 'Database Management Systems for Business', author: 'C.J. Date', subject: 'Business Databases', publisher: 'Pearson', edition: '8th Edition', publicationYear: '2015', totalCopies: 4, description: 'Relational tables, SQL reporting, and transactional integrity in commerce.' },
    { title: 'Computer Applications in Business', author: 'S. Sudalaimuthu, S. Anthony Raj', subject: 'Commerce Computing', publisher: 'Himalaya Publishing House', edition: '3rd Edition', publicationYear: '2020', totalCopies: 5, description: 'Word processing, financial spreadsheets, and commercial DBMS lab exercises.' },
    { title: 'E-Commerce: Business, Technology, Society', author: 'Kenneth C. Laudon, Carol Guercio Traver', subject: 'Electronic Commerce', publisher: 'Pearson', edition: '17th Edition', publicationYear: '2022', totalCopies: 4, description: 'Digital storefronts, UPI/payment security, supply chains, and e-marketing.' },
    { title: 'Python for Commerce and Finance', author: 'Yves Hilpisch', subject: 'Financial Computing', publisher: 'O Reilly Media', edition: '2nd Edition', publicationYear: '2018', totalCopies: 3, description: 'Data analysis for financial statements, portfolios, and risk calculations.' },
    { title: 'Accounting Information Systems', author: 'Marshall B. Romney, Paul John Steinbart', subject: 'Accounting Systems', publisher: 'Pearson', edition: '15th Edition', publicationYear: '2021', totalCopies: 4, description: 'Revenue/expenditure cycles, internal controls, and ERP audit trails.' },
    { title: 'Financial Accounting Principles', author: 'R.S.N. Pillai, Bagavathi', subject: 'Financial Accounting', publisher: 'S. Chand Publishing', edition: 'Reprint', publicationYear: '2019', totalCopies: 5, description: 'Trial balances, final accounts, and partnership adjustments.' },
    { title: 'Cost and Management Accounting', author: 'M.N. Arora', subject: 'Cost Accounting', publisher: 'Vikas Publishing', edition: '11th Edition', publicationYear: '2020', totalCopies: 4, description: 'Job costing, standard costing, variance analysis, and flexible budgets.' },
    { title: 'Business Analytics with Excel and Power BI', author: 'Wayne L. Winston', subject: 'Business Intelligence', publisher: 'Microsoft Press', edition: '7th Edition', publicationYear: '2022', totalCopies: 4, description: 'Dashboards, sensitivity tables, regression, and financial forecasting.' },
    { title: 'Web Designing for Commerce Applications', author: 'Ivan Bayross', subject: 'Commercial Web Apps', publisher: 'BPB Publications', edition: '5th Edition', publicationYear: '2018', totalCopies: 4, description: 'Building product catalogues, shopping forms, and SQL-backed portals.' },
    { title: 'Income Tax and E-Filing Procedures', author: 'Girish Ahuja, Ravi Gupta', subject: 'Digital Taxation', publisher: 'Wolters Kluwer', edition: 'Revised', publicationYear: '2023', totalCopies: 4, description: 'ITR portals, TDS reconciliation, Form 26AS, and assessment procedures.' },
    { title: 'Cyber Law and Information Technology Act', author: 'Pavan Duggal', subject: 'Cyber Law', publisher: 'Universal Law Publishing', edition: '4th Edition', publicationYear: '2020', totalCopies: 3, description: 'Digital signatures, electronic contracts, and IT Act compliance for commerce.' },
    { title: 'Banking Technology and Digital Payments', author: 'K.M. Bhattacharya', subject: 'FinTech & Banking IT', publisher: 'Himalaya Publishing House', edition: '2nd Edition', publicationYear: '2021', totalCopies: 3, description: 'Core banking solutions, NEFT/RTGS/UPI rails, and fraud controls.' },
    { title: 'Visual Programming with C# and SQL', author: 'Julia Case Bradley', subject: 'Commercial Software Dev', publisher: 'McGraw-Hill', edition: '6th Edition', publicationYear: '2017', totalCopies: 3, description: 'Billing, inventory, and payroll GUI applications connected to SQL tables.' },
    { title: 'Quantitative Methods for Business Decisions', author: 'S.P. Gupta', subject: 'Business Statistics', publisher: 'Sultan Chand & Sons', edition: 'Revised', publicationYear: '2020', totalCopies: 4, description: 'Time series forecasting, probability, and statistical quality checks.' },
    { title: 'Corporate Secretaryship and MCA E-Filing', author: 'N.D. Kapoor', subject: 'Corporate Compliance', publisher: 'Sultan Chand & Sons', edition: '12th Edition', publicationYear: '2020', totalCopies: 3, description: 'Digital corporate filings, DIN, ROC returns, and board resolutions.' },
    { title: 'Cloud Accounting and SaaS Ledger Tools', author: 'D.S. Rawat', subject: 'Modern Accounting Tech', publisher: 'Taxmann Publications', edition: '2nd Edition', publicationYear: '2022', totalCopies: 3, description: 'Automated bank reconciliation, e-invoicing, and cloud ERP ledgers.' },
    { title: 'Multimedia and Presentation Design for Business', author: 'Ramesh Bangia', subject: 'Corporate Media', publisher: 'Firewall Media', edition: '2nd Edition', publicationYear: '2017', totalCopies: 3, description: 'Visual data storytelling, charts, and commercial reporting tools.' },
  ],
  'dept-11': [
    { title: 'Krause and Mahan Food and the Nutrition Care Process', author: 'Janice L. Raymond, Kelly Morrow', subject: 'Clinical Nutrition & Dietetics', publisher: 'Elsevier', edition: '15th Edition', publicationYear: '2020', totalCopies: 5, description: 'Nutrition assessment, medical nutrition therapy, and therapeutic meal planning.' },
    { title: 'Fundamentals of Foods, Nutrition and Diet Therapy', author: 'Sumati R. Mudambi, M.V. Rajagopal', subject: 'Basic Nutrition', publisher: 'New Age International', edition: '7th Edition', publicationYear: '2018', totalCopies: 6, description: 'Macronutrients, vitamins, minerals, and lifecycle dietary guidelines.' },
    { title: 'Food Science', author: 'B. Srilakshmi', subject: 'Food Science', publisher: 'New Age International', edition: '8th Edition', publicationYear: '2021', totalCopies: 6, description: 'Chemistry and cooking properties of cereals, pulses, dairy, and fruits.' },
    { title: 'Dietetics', author: 'B. Srilakshmi', subject: 'Therapeutic Dietetics', publisher: 'New Age International', edition: '8th Edition', publicationYear: '2019', totalCopies: 5, description: 'Diet plans for diabetes, cardiovascular, renal, and hepatic conditions.' },
    { title: 'Nutrition Science', author: 'B. Srilakshmi', subject: 'Human Nutrition', publisher: 'New Age International', edition: '7th Edition', publicationYear: '2021', totalCopies: 5, description: 'Digestion, energy metabolism, RDA standards, and deficiency disorders.' },
    { title: 'Food Microbiology', author: 'William C. Frazier, Dennis C. Westhoff', subject: 'Food Microbiology', publisher: 'McGraw-Hill', edition: '5th Edition', publicationYear: '2014', totalCopies: 4, description: 'Food spoilage organisms, fermentation, preservation, and HACCP safety.' },
    { title: 'Community Nutrition and Public Health', author: 'N. Swaminathan', subject: 'Public Health Nutrition', publisher: 'Bappco Publications', edition: 'Revised Edition', publicationYear: '2018', totalCopies: 4, description: 'Anthropometry, ICDS, malnutrition surveillance, and nutrition education.' },
    { title: 'Sports and Exercise Nutrition', author: 'William D. McArdle, Frank I. Katch', subject: 'Sports Nutrition', publisher: 'Wolters Kluwer', edition: '5th Edition', publicationYear: '2019', totalCopies: 3, description: 'Ergogenic nutrition, hydration, glycogen loading, and athletic recovery.' },
    { title: 'Textbook of Human Physiology', author: 'K. Sembulingam, Prema Sembulingam', subject: 'Human Physiology', publisher: 'Jaypee Brothers', edition: '8th Edition', publicationYear: '2019', totalCopies: 4, description: 'Gastrointestinal, endocrine, renal, and cardiovascular physiology for nutritionists.' },
    { title: 'Food Preservation and Processing', author: 'N.N. Potter, J.H. Hotchkiss', subject: 'Food Technology', publisher: 'CBS Publishers', edition: '5th Edition', publicationYear: '2015', totalCopies: 3, description: 'Thermal processing, dehydration, cold chain, and packaging safety.' },
    { title: 'Nutritive Value of Indian Foods', author: 'C. Gopalan, B.V. Rama Sastri', subject: 'Indian Dietary Composition', publisher: 'ICMR-NIN', edition: 'Revised Edition', publicationYear: '2016', totalCopies: 5, description: 'Reference tables of caloric and micronutrient composition of Indian foods.' },
    { title: 'Food Chemistry', author: 'Lillian Hoagland Meyer', subject: 'Food Chemistry', publisher: 'CBS Publishers', edition: 'Reprint', publicationYear: '2014', totalCopies: 3, description: 'Water activity, lipids, flavor compounds, pigments, and food additives.' },
    { title: 'Food Service Management and Catering', author: 'Mohini Sethi', subject: 'Institutional Food Service', publisher: 'New Age International', edition: '4th Edition', publicationYear: '2016', totalCopies: 4, description: 'Hospital dietary kitchens, menu costing, sanitation, and equipment layout.' },
    { title: 'Pediatric and Maternal Nutrition', author: 'Elizabeth Ward', subject: 'Lifecycle Nutrition', publisher: 'Academy of Nutrition', edition: '3rd Edition', publicationYear: '2019', totalCopies: 3, description: 'Prenatal requirements, lactation, weaning foods, and adolescent nutrition.' },
    { title: 'Food Quality Control and FSSAI Standards', author: 'P.V.K. Reddy', subject: 'Food Safety & Standards', publisher: 'BSP Books', edition: '2nd Edition', publicationYear: '2020', totalCopies: 3, description: 'Sensory evaluation, adulteration testing, ISO 22000, and food labeling.' },
    { title: 'Functional Foods and Nutraceuticals', author: 'Rotimi E. Aluko', subject: 'Nutraceuticals', publisher: 'Springer', edition: '1st Edition', publicationYear: '2012', totalCopies: 3, description: 'Probiotics, phytochemicals, omega-3 fatty acids, and bioactive peptides.' },
    { title: 'Principles of Nutritional Assessment', author: 'Rosalind S. Gibson', subject: 'Nutritional Assessment', publisher: 'Oxford University Press', edition: '2nd Edition', publicationYear: '2015', totalCopies: 3, description: 'Dietary recalls, biochemical markers, and clinical malnutrition screening.' },
    { title: 'Nutritional Biochemistry', author: 'Tom Brody', subject: 'Nutritional Biochemistry', publisher: 'Academic Press', edition: '2nd Edition', publicationYear: '2014', totalCopies: 4, description: 'Metabolic regulation of nutrients, folate cycle, and trace mineral transport.' },
    { title: 'Bakery and Confectionery Technology', author: 'Yogambal Ashokkumar', subject: 'Food Production', publisher: 'PHI Learning', edition: '2nd Edition', publicationYear: '2018', totalCopies: 3, description: 'Gluten chemistry, leavening, quality defects, and fortified baked goods.' },
    { title: 'Ayurvedic and Traditional Indian Dietetics', author: 'Dr. K.R. Srikantha Murthy', subject: 'Traditional Nutrition', publisher: 'Chaukhambha Orientalia', edition: 'Reprint', publicationYear: '2017', totalCopies: 2, description: 'Seasonal foods, spice bioactives, and traditional dietary compatibility.' },
  ],
  'dept-12': [
    { title: 'Artificial Intelligence: A Modern Approach', author: 'Stuart Russell, Peter Norvig', subject: 'Artificial Intelligence', publisher: 'Pearson', edition: '4th Edition', publicationYear: '2020', totalCopies: 1, description: 'Intelligent agents, heuristic search, probabilistic reasoning, ML, and robotics.' },
    { title: 'Hands-On Machine Learning with Scikit-Learn, Keras, and TensorFlow', author: 'Aurelien Geron', subject: 'Machine Learning', publisher: 'O Reilly Media', edition: '3rd Edition', publicationYear: '2022', totalCopies: 5, description: 'End-to-end ML pipelines, ensemble trees, neural nets, and transformers.' },
    { title: 'Pattern Recognition and Machine Learning', author: 'Christopher M. Bishop', subject: 'Statistical ML', publisher: 'Springer', edition: '1st Edition', publicationYear: '2011', totalCopies: 4, description: 'Bayesian inference, linear models, kernel methods, and graphical models.' },
    { title: 'Deep Learning', author: 'Ian Goodfellow, Yoshua Bengio, Aaron Courville', subject: 'Deep Learning', publisher: 'MIT Press', edition: '1st Edition', publicationYear: '2016', totalCopies: 4, description: 'Mathematical foundations of MLPs, CNNs, RNNs, optimization, and generative models.' },
    { title: 'Machine Learning', author: 'Tom M. Mitchell', subject: 'ML Theory', publisher: 'McGraw-Hill', edition: 'Indian Edition', publicationYear: '2017', totalCopies: 4, description: 'Concept learning, decision trees, neural networks, and reinforcement learning.' },
    { title: 'Speech and Language Processing', author: 'Daniel Jurafsky, James H. Martin', subject: 'Natural Language Processing', publisher: 'Pearson', edition: '3rd Draft', publicationYear: '2023', totalCopies: 4, description: 'Tokenization, word embeddings, transformers, parsing, and dialogue systems.' },
    { title: 'Reinforcement Learning: An Introduction', author: 'Richard S. Sutton, Andrew G. Barto', subject: 'Reinforcement Learning', publisher: 'MIT Press', edition: '2nd Edition', publicationYear: '2018', totalCopies: 3, description: 'MDPs, dynamic programming, Q-learning, and policy gradient algorithms.' },
    { title: 'Computer Vision: Algorithms and Applications', author: 'Richard Szeliski', subject: 'Computer Vision', publisher: 'Springer', edition: '2nd Edition', publicationYear: '2022', totalCopies: 3, description: 'Feature detection, image segmentation, 3D reconstruction, and object recognition.' },
    { title: 'Mathematics for Machine Learning', author: 'Marc Peter Deisenroth, A. Aldo Faisal', subject: 'Math for AI', publisher: 'Cambridge University Press', edition: '1st Edition', publicationYear: '2020', totalCopies: 5, description: 'Linear algebra, vector calculus, probability, and optimization for ML.' },
    { title: 'Probabilistic Graphical Models', author: 'Daphne Koller, Nir Friedman', subject: 'Probabilistic AI', publisher: 'MIT Press', edition: '1st Edition', publicationYear: '2009', totalCopies: 2, description: 'Bayesian networks, Markov random fields, and exact/approximate inference.' },
    { title: 'Deep Learning with Python', author: 'Francois Chollet', subject: 'Neural Networks in Python', publisher: 'Manning Publications', edition: '2nd Edition', publicationYear: '2021', totalCopies: 4, description: 'Practical Keras workflows for vision, time series, and text generation.' },
    { title: 'Natural Language Processing with Transformers', author: 'Lewis Tunstall, Leandro von Werra', subject: 'Transformer Models', publisher: 'O Reilly Media', edition: '1st Edition', publicationYear: '2022', totalCopies: 4, description: 'Fine-tuning encoder/decoder language models and retrieval workflows.' },
    { title: 'Digital Image Processing', author: 'Rafael C. Gonzalez, Richard E. Woods', subject: 'Image Processing', publisher: 'Pearson', edition: '4th Edition', publicationYear: '2018', totalCopies: 4, description: 'Spatial filtering, frequency transforms, morphological processing, and segmentation.' },
    { title: 'Neural Networks and Deep Learning', author: 'Charu C. Aggarwal', subject: 'Neural Architectures', publisher: 'Springer', edition: '2nd Edition', publicationYear: '2023', totalCopies: 3, description: 'Backpropagation, regularization, attention mechanisms, and graph neural nets.' },
    { title: 'Building Machine Learning Powered Applications', author: 'Emmanuel Ameisen', subject: 'Applied MLOps', publisher: 'O Reilly Media', edition: '1st Edition', publicationYear: '2020', totalCopies: 3, description: 'Scoping ML metrics, error analysis, deployment pipelines, and monitoring.' },
    { title: 'Robotics, Vision and Control', author: 'Peter Corke', subject: 'Intelligent Robotics', publisher: 'Springer', edition: '3rd Edition', publicationYear: '2023', totalCopies: 3, description: 'Kinematics, mobile robot navigation, and visual servoing in Python.' },
    { title: 'AI Ethics and Responsible Systems', author: 'Mark Coeckelbergh', subject: 'AI Ethics', publisher: 'MIT Press', edition: '1st Edition', publicationYear: '2020', totalCopies: 3, description: 'Algorithmic fairness, transparency, privacy, and societal governance of AI.' },
    { title: 'Explainable AI (XAI) for Practitioners', author: 'Pradeepta Mishra', subject: 'Model Interpretability', publisher: 'Apress', edition: '1st Edition', publicationYear: '2021', totalCopies: 3, description: 'SHAP, LIME, saliency maps, and auditable decision boundaries.' },
    { title: 'Generative Deep Learning', author: 'David Foster', subject: 'Generative AI', publisher: 'O Reilly Media', edition: '2nd Edition', publicationYear: '2023', totalCopies: 4, description: 'VAEs, GANs, diffusion models, and autoregressive sequence generation.' },
    { title: 'Introduction to Knowledge Representation and Reasoning', author: 'Ronald J. Brachman, Hector J. Levesque', subject: 'Knowledge Representation', publisher: 'Morgan Kaufmann', edition: '1st Edition', publicationYear: '2014', totalCopies: 3, description: 'First-order logic, semantic networks, ontologies, and automated planning.' },
  ],
  'dept-13': [
    { title: 'Banking Law and Practice', author: 'P.N. Varshney', subject: 'Banking Law', publisher: 'Sultan Chand & Sons', edition: '26th Edition', publicationYear: '2021', totalCopies: 5, description: 'Banker-customer relationship, negotiable instruments, KYC, and RBI guidelines.' },
    { title: 'Banking Theory, Law and Practice', author: 'E. Gordon, K. Natarajan', subject: 'Banking Principles', publisher: 'Himalaya Publishing House', edition: '27th Edition', publicationYear: '2021', totalCopies: 6, description: 'Commercial banking, central bank tools, NPA resolution, and credit appraisal.' },
    { title: 'Money, Banking, International Trade and Public Finance', author: 'M.L. Jhingan', subject: 'Monetary Economics', publisher: 'Vrinda Publications', edition: '8th Edition', publicationYear: '2019', totalCopies: 4, description: 'Monetary policy transmission, money supply, central banking, and fiscal policy.' },
    { title: 'Risk Management in Banks', author: 'Indian Institute of Banking & Finance', subject: 'Bank Risk & Basel III', publisher: 'Macmillan', edition: 'Revised Edition', publicationYear: '2020', totalCopies: 4, description: 'Credit risk, market risk, operational risk, and Basel III capital adequacy.' },
    { title: 'Principles and Practices of Banking', author: 'IIBF Academic Editorial', subject: 'Retail & Corporate Banking', publisher: 'Macmillan', edition: '4th Edition', publicationYear: '2021', totalCopies: 5, description: 'Deposit products, priority sector lending, digital banking, and ethics.' },
    { title: 'International Banking and Forex Operations', author: 'A.K. Seth', subject: 'Foreign Exchange', publisher: 'Galgotia Publishing', edition: '3rd Edition', publicationYear: '2019', totalCopies: 3, description: 'Letters of credit, FEMA compliance, Nostro/Vostro accounts, and hedging.' },
    { title: 'Principles of Insurance and Risk Management', author: 'M.N. Mishra, S.B. Mishra', subject: 'Insurance', publisher: 'S. Chand Publishing', edition: '22nd Edition', publicationYear: '2020', totalCopies: 4, description: 'Life and general insurance contracts, underwriting, and IRDAI regulation.' },
    { title: 'Financial Markets and Institutions', author: 'L.M. Bhole, Jitendra Mahakud', subject: 'Financial Institutions', publisher: 'McGraw-Hill', edition: '6th Edition', publicationYear: '2017', totalCopies: 4, description: 'NBFCs, bond markets, commercial paper, and development banks.' },
    { title: 'Corporate Accounting for Banking', author: 'S.N. Maheshwari, S.K. Maheshwari', subject: 'Bank Financial Statements', publisher: 'Vikas Publishing', edition: '6th Edition', publicationYear: '2020', totalCopies: 4, description: 'Banking company profit & loss schedules, CRR/SLR, and asset classification.' },
    { title: 'Credit Appraisal and Project Finance', author: 'R.K. Gupta', subject: 'Credit Management', publisher: 'Taxmann Publications', edition: '3rd Edition', publicationYear: '2021', totalCopies: 3, description: 'Working capital assessment, DSCR, CMA data, and term loan evaluation.' },
    { title: 'Microfinance and Financial Inclusion', author: 'K.G. Karmakar', subject: 'Rural & Micro Banking', publisher: 'Sage Publications', edition: '2nd Edition', publicationYear: '2018', totalCopies: 3, description: 'SHG-bank linkage, regional rural banks, and digital inclusion models.' },
    { title: 'Investment Analysis and Portfolio Management', author: 'Prasanna Chandra', subject: 'Investment Banking', publisher: 'McGraw-Hill', edition: '6th Edition', publicationYear: '2021', totalCopies: 4, description: 'Equity valuation, fixed income duration, CAPM, and mutual funds.' },
    { title: 'Central Banking and Monetary Policy in India', author: 'Y.V. Reddy', subject: 'Central Banking', publisher: 'Academic Foundation', edition: 'Reprint', publicationYear: '2017', totalCopies: 3, description: 'Reserve Bank of India inflation targeting, liquidity adjustment, and regulation.' },
    { title: 'Treasury Management in Banks', author: 'S.K. Bagchi', subject: 'Treasury Operations', publisher: 'Jaico Publishing', edition: '2nd Edition', publicationYear: '2018', totalCopies: 3, description: 'Asset-liability management (ALM), G-Secs, call money, and interest rate swaps.' },
    { title: 'Digital Banking and FinTech Innovations', author: 'Susanne Chishti, Janos Barberis', subject: 'FinTech', publisher: 'Wiley', edition: '1st Edition', publicationYear: '2018', totalCopies: 3, description: 'Open banking APIs, mobile wallets, regtech, and instant settlement.' },
    { title: 'Merchant Banking and Financial Services', author: 'M.Y. Khan', subject: 'Merchant Banking', publisher: 'McGraw-Hill', edition: '10th Edition', publicationYear: '2019', totalCopies: 4, description: 'IPO underwriting, leasing, factoring, venture capital, and credit rating.' },
    { title: 'Customer Relationship Management in Banks', author: 'V. Kumar, Werner Reinartz', subject: 'Bank Marketing', publisher: 'Springer', edition: '3rd Edition', publicationYear: '2018', totalCopies: 3, description: 'Customer lifetime value, branch service quality, and retention analytics.' },
    { title: 'Auditing and Inspection of Banks', author: 'CA Kamal Garg', subject: 'Bank Audit', publisher: 'Bharat Law House', edition: 'Updated', publicationYear: '2022', totalCopies: 3, description: 'Concurrent audit, LFAR reporting, and treasury verification.' },
    { title: 'Business Law for Banking Professionals', author: 'R.K. Bangia', subject: 'Commercial & Banking Law', publisher: 'Allahabad Law Agency', edition: 'Revised', publicationYear: '2020', totalCopies: 4, description: 'SARFAESI Act, Insolvency & Bankruptcy Code, and recovery tribunals.' },
    { title: 'Financial Derivatives: Theory and Practice', author: 'S.S.S. Kumar', subject: 'Derivatives', publisher: 'PHI Learning', edition: '2nd Edition', publicationYear: '2018', totalCopies: 3, description: 'Forwards, futures, options pricing, and currency hedging instruments.' },
  ],
  'dept-14': [
    { title: 'An Introduction to Statistical Learning', author: 'Gareth James, Daniela Witten, Trevor Hastie', subject: 'Statistical Learning', publisher: 'Springer', edition: '2nd Edition', publicationYear: '2021', totalCopies: 5, description: 'Regression, classification, resampling, tree ensembles, and unsupervised learning.' },
    { title: 'Python for Data Analysis', author: 'Wes McKinney', subject: 'Data Wrangling & Python', publisher: 'O Reilly Media', edition: '3rd Edition', publicationYear: '2022', totalCopies: 6, description: 'Data cleaning, transformation, and time series analysis with pandas and NumPy.' },
    { title: 'Data Science from Scratch', author: 'Joel Grus', subject: 'Data Science Foundations', publisher: 'O Reilly Media', edition: '2nd Edition', publicationYear: '2019', totalCopies: 4, description: 'Implementing statistics, gradient descent, clustering, and NLP from first principles.' },
    { title: 'Python Data Science Handbook', author: 'Jake VanderPlas', subject: 'Scientific Python', publisher: 'O Reilly Media', edition: '2nd Edition', publicationYear: '2022', totalCopies: 5, description: 'IPython, NumPy, pandas, Matplotlib, and Scikit-Learn reference guide.' },
    { title: 'Data Mining: Concepts and Techniques', author: 'Jiawei Han, Micheline Kamber', subject: 'Data Mining', publisher: 'Morgan Kaufmann', edition: '4th Edition', publicationYear: '2022', totalCopies: 4, description: 'Association rules, clustering, classification, and outlier detection.' },
    { title: 'Mining of Massive Datasets', author: 'Jure Leskovec, Anand Rajaraman', subject: 'Big Data Algorithms', publisher: 'Cambridge University Press', edition: '3rd Edition', publicationYear: '2020', totalCopies: 3, description: 'MapReduce, locality-sensitive hashing, link analysis, and recommender systems.' },
    { title: 'Storytelling with Data', author: 'Cole Nussbaumer Knaflic', subject: 'Data Visualization', publisher: 'Wiley', edition: '1st Edition', publicationYear: '2015', totalCopies: 4, description: 'Visual hierarchy, chart selection, clutter removal, and executive storytelling.' },
    { title: 'Practical Statistics for Data Scientists', author: 'Peter Bruce, Andrew Bruce', subject: 'Applied Statistics', publisher: 'O Reilly Media', edition: '2nd Edition', publicationYear: '2020', totalCopies: 5, description: 'Exploratory analysis, A/B testing, sampling bias, and statistical modeling.' },
    { title: 'R for Data Science', author: 'Hadley Wickham, Mine Cetinkaya-Rundel', subject: 'R Programming & Tidyverse', publisher: 'O Reilly Media', edition: '2nd Edition', publicationYear: '2023', totalCopies: 4, description: 'Tidy data, ggplot2 visualization, data transformation, and reproducible reporting.' },
    { title: 'Hadoop: The Definitive Guide', author: 'Tom White', subject: 'Big Data Storage', publisher: 'O Reilly Media', edition: '4th Edition', publicationYear: '2015', totalCopies: 3, description: 'HDFS, YARN, MapReduce, Hive, and distributed cluster architecture.' },
    { title: 'Spark: The Definitive Guide', author: 'Bill Chambers, Matei Zaharia', subject: 'Apache Spark', publisher: 'O Reilly Media', edition: '1st Edition', publicationYear: '2018', totalCopies: 3, description: 'Structured streaming, DataFrames, Catalyst optimizer, and MLlib.' },
    { title: 'Think Stats: Exploratory Data Analysis', author: 'Allen B. Downey', subject: 'Exploratory Data Analysis', publisher: 'O Reilly Media', edition: '2nd Edition', publicationYear: '2014', totalCopies: 4, description: 'Distributions, probability mass functions, correlation, and hypothesis tests.' },
    { title: 'Fundamentals of Data Engineering', author: 'Joe Reis, Matt Housley', subject: 'Data Engineering', publisher: 'O Reilly Media', edition: '1st Edition', publicationYear: '2022', totalCopies: 4, description: 'Data lifecycle, ingestion, lakehouses, orchestration, and data quality.' },
    { title: 'Bayesian Data Analysis', author: 'Andrew Gelman, John B. Carlin', subject: 'Bayesian Statistics', publisher: 'CRC Press', edition: '3rd Edition', publicationYear: '2013', totalCopies: 2, description: 'Posterior simulation, hierarchical models, and MCMC diagnostics.' },
    { title: 'Forecasting: Principles and Practice', author: 'Rob J. Hyndman, George Athanasopoulos', subject: 'Time Series Forecasting', publisher: 'OTexts', edition: '3rd Edition', publicationYear: '2021', totalCopies: 4, description: 'Exponential smoothing, ARIMA models, seasonality, and forecast evaluation.' },
    { title: 'The Visual Display of Quantitative Information', author: 'Edward R. Tufte', subject: 'Information Design', publisher: 'Graphics Press', edition: '2nd Edition', publicationYear: '2001', totalCopies: 3, description: 'Graphical integrity, data-ink ratio, and high-density statistical charts.' },
    { title: 'Feature Engineering for Machine Learning', author: 'Alice Zheng, Amanda Casari', subject: 'Feature Engineering', publisher: 'O Reilly Media', edition: '1st Edition', publicationYear: '2018', totalCopies: 3, description: 'Scaling, encoding categorical variables, text vectorization, and PCA.' },
    { title: 'Designing Dashboards with Tableau and Power BI', author: 'Steve Wexler, Jeffrey Shaffer', subject: 'BI Dashboards', publisher: 'Wiley', edition: '1st Edition', publicationYear: '2017', totalCopies: 3, description: 'KPI design patterns, interactive filters, and operational analytics.' },
    { title: 'Probability and Statistics for Data Science', author: 'Norman Matloff', subject: 'Probability Theory', publisher: 'CRC Press', edition: '1st Edition', publicationYear: '2019', totalCopies: 4, description: 'Discrete/continuous random variables, maximum likelihood, and PCA.' },
    { title: 'NoSQL Distilled', author: 'Pramod J. Sadalage, Martin Fowler', subject: 'Document & Graph Databases', publisher: 'Addison-Wesley', edition: '1st Edition', publicationYear: '2012', totalCopies: 3, description: 'Document, key-value, column-family, and graph database trade-offs.' },
  ],
  'dept-15': [
    { title: 'Principles of Gene Manipulation and Genomics', author: 'Sandy B. Primrose, Richard Twyman', subject: 'Genetic Engineering', publisher: 'Wiley-Blackwell', edition: '7th Edition', publicationYear: '2016', totalCopies: 5, description: 'Restriction enzymes, cloning vectors, CRISPR editing, and genome sequencing.' },
    { title: 'Bioprocess Engineering Principles', author: 'Pauline M. Doran', subject: 'Bioprocess Engineering', publisher: 'Academic Press', edition: '2nd Edition', publicationYear: '2013', totalCopies: 4, description: 'Bioreactor mass balances, aeration, sterilization, and downstream purification.' },
    { title: 'A Textbook of Biotechnology', author: 'R.C. Dubey', subject: 'General Biotechnology', publisher: 'S. Chand Publishing', edition: '5th Edition', publicationYear: '2014', totalCopies: 6, description: 'Recombinant DNA, plant tissue culture, fermentation, and environmental biotech.' },
    { title: 'Biotechnology: Expanding Horizons', author: 'B.D. Singh', subject: 'Applied Biotechnology', publisher: 'Kalyani Publishers', edition: '4th Edition', publicationYear: '2015', totalCopies: 5, description: 'Transgenics, monoclonal antibodies, biofuels, and enzyme immobilization.' },
    { title: 'Molecular Cloning: A Laboratory Manual', author: 'Michael R. Green, Joseph Sambrook', subject: 'Molecular Biology Lab', publisher: 'CSHL Press', edition: '4th Edition', publicationYear: '2012', totalCopies: 3, description: 'PCR protocols, plasmid transformation, blotting, and expression libraries.' },
    { title: 'Plant Tissue Culture: Theory and Practice', author: 'S.S. Bhojwani, M.K. Razdan', subject: 'Plant Biotechnology', publisher: 'Elsevier', edition: 'Revised Edition', publicationYear: '2013', totalCopies: 4, description: 'Micropropagation, somatic embryogenesis, protoplast fusion, and hardening.' },
    { title: 'Bioinformatics: Sequence and Genome Analysis', author: 'David W. Mount', subject: 'Bioinformatics', publisher: 'CSHL Press', edition: '2nd Edition', publicationYear: '2013', totalCopies: 4, description: 'BLAST sequence alignment, phylogenetics, hidden Markov models, and protein folding.' },
    { title: 'Industrial Microbiology', author: 'L.E. Casida', subject: 'Industrial Fermentation', publisher: 'New Age International', edition: 'Reprint', publicationYear: '2015', totalCopies: 4, description: 'Antibiotic production, organic acids, amino acids, and microbial strain improvement.' },
    { title: 'Animal Cell Culture: A Practical Approach', author: 'R. Ian Freshney', subject: 'Animal Biotechnology', publisher: 'Wiley-Blackwell', edition: '7th Edition', publicationYear: '2016', totalCopies: 3, description: 'Aseptic media preparation, cell line maintenance, cryopreservation, and assays.' },
    { title: 'Bioprocess Engineering: Basic Concepts', author: 'Michael L. Shuler, Fikret Kargi', subject: 'Fermentation Kinetics', publisher: 'Pearson', edition: '3rd Edition', publicationYear: '2017', totalCopies: 4, description: 'Monod growth kinetics, fed-batch reactors, and scale-up criteria.' },
    { title: 'Immunology and Immunotechnology', author: 'Ashim K. Chakravarty', subject: 'Immunotechnology', publisher: 'Oxford University Press', edition: '2nd Edition', publicationYear: '2016', totalCopies: 4, description: 'ELISA, hybridoma technology, vaccine design, and immunodiagnostics.' },
    { title: 'Bioseparation Science and Engineering', author: 'Roger G. Harrison, Paul Todd', subject: 'Downstream Processing', publisher: 'Oxford University Press', edition: '2nd Edition', publicationYear: '2015', totalCopies: 3, description: 'Cell disruption, ultrafiltration, affinity chromatography, and lyophilization.' },
    { title: 'Microbial Genetics', author: 'Stanley R. Maloy, John E. Cronan', subject: 'Microbial Genetics', publisher: 'Jones & Bartlett', edition: '2nd Edition', publicationYear: '2014', totalCopies: 3, description: 'Operon regulation, plasmids, conjugation, transduction, and transposons.' },
    { title: 'Environmental Biotechnology: Principles and Applications', author: 'Bruce E. Rittmann, Perry L. McCarty', subject: 'Environmental Biotech', publisher: 'McGraw-Hill', edition: '2nd Edition', publicationYear: '2020', totalCopies: 3, description: 'Bioremediation, wastewater biofilms, anaerobic digestion, and bioenergy.' },
    { title: 'Bioethics, Biosafety and IPR', author: 'Sateesh M.K.', subject: 'Biosafety & Patents', publisher: 'I.K. International', edition: '2nd Edition', publicationYear: '2016', totalCopies: 4, description: 'Biosafety levels, GMO regulations, patenting biological inventions, and ethics.' },
    { title: 'Genes XII', author: 'Jocelyn E. Krebs, Elliott S. Goldstein', subject: 'Molecular Genetics', publisher: 'Jones & Bartlett', edition: '12th Edition', publicationYear: '2017', totalCopies: 3, description: 'Chromatin remodeling, RNA splicing, epigenetics, and genome organization.' },
    { title: 'Nanobiotechnology: Concepts, Applications and Perspectives', author: 'Christof M. Niemeyer, Chad A. Mirkin', subject: 'Nanobiotechnology', publisher: 'Wiley-VCH', edition: 'Reprint', publicationYear: '2015', totalCopies: 2, description: 'Biosensors, targeted nanocarriers, and DNA nanostructures.' },
    { title: 'Essentials of Bioinformatics', author: 'Jin Xiong', subject: 'Computational Biology', publisher: 'Cambridge University Press', edition: '1st Edition', publicationYear: '2013', totalCopies: 4, description: 'NCBI databases, structural prediction, and comparative genomics.' },
    { title: 'Food and Beverage Biotechnology', author: 'Perry Johnson-Green', subject: 'Food Biotechnology', publisher: 'CRC Press', edition: '2nd Edition', publicationYear: '2015', totalCopies: 3, description: 'Starter cultures, enzyme-modified foods, and rapid pathogen detection.' },
    { title: 'Stem Cell Biology and Regenerative Medicine', author: 'Jonathan M.W. Slack', subject: 'Stem Cell Tech', publisher: 'Wiley-Blackwell', edition: '2nd Edition', publicationYear: '2018', totalCopies: 3, description: 'Pluripotent stem cells, tissue scaffolding, and therapeutic differentiation.' },
  ],
};

export function generate300SampleBooks(
  departments: Array<Omit<Department, 'createdAt' | 'updatedAt'>> = INITIAL_DEPARTMENTS,
  racks: Array<Omit<Rack, 'createdAt' | 'updatedAt'>> = generate50SampleRacks(departments)
): Array<Omit<Book, 'createdAt' | 'updatedAt'>> {
  const books: Array<Omit<Book, 'createdAt' | 'updatedAt'>> = [];
  let physicalOrder = 1;

  for (const dept of departments) {
    const templates = DEPARTMENT_BOOKS_CATALOG[dept.id] || [];
    const deptRacks = racks.filter((r) => r.departmentId === dept.id);
    const prefix = safeRackPrefix(dept.code);

    templates.forEach((tpl, idx) => {
      const bookId = `BK-${prefix}-${String(idx + 1).padStart(3, '0')}`;
      const rack = deptRacks[idx % Math.max(1, deptRacks.length)];
      const rackId = rack ? rack.id : `${prefix}-R01`;
      const shelfNumber = DEFAULT_SHELVES[Math.floor(idx / Math.max(1, deptRacks.length)) % DEFAULT_SHELVES.length];

      // BK-AIML-001 matches the sample active borrow demo TX_SAMPLE_001 for AI&ML24-01
      const isDemoBorrowed = bookId === 'BK-AIML-001';
      const totalCopies = tpl.totalCopies;
      const availableCopies = isDemoBorrowed ? 0 : totalCopies;

      books.push({
        id: toFirestoreSafeId(bookId),
        bookId,
        title: tpl.title,
        author: tpl.author,
        description: tpl.description,
        departmentId: dept.id,
        departmentName: dept.name,
        rackId,
        shelfNumber,
        physicalOrderIndex: physicalOrder++,
        edition: tpl.edition,
        publisher: tpl.publisher,
        publicationYear: tpl.publicationYear,
        isbn: '', // Intentionally left blank unless verified — never invent ISBNs
        subject: tpl.subject,
        totalCopies,
        availableCopies,
        coverUrl: dept.imageUrl || '',
        coverStatus: dept.imageUrl ? 'confirmed' : 'placeholder',
        availability: availableCopies > 0 ? 'available' : 'borrowed',
        currentBorrowId: isDemoBorrowed ? 'TX_SAMPLE_001' : '',
        currentBorrowerRoll: isDemoBorrowed ? 'AI&ML24-01' : '',
        isSampleData: true,
      });
    });
  }

  return books;
}

const SAMPLE_FIRST_NAMES = [
  'Ananya', 'Karthik', 'Meera', 'Aravindhan', 'Divya', 'Praveen', 'Keerthana', 'Surya', 'Harini', 'Vikram',
  'Nandhini', 'Raghav', 'Pavithra', 'Dinesh', 'Shruthi', 'Bharath', 'Aishwarya', 'Nithesh', 'Deepika', 'Sathish',
  'Kavya', 'Gokul', 'Varsha', 'Santhosh', 'Monika', 'Kishore', 'Swetha', 'Ajay', 'Lavanya', 'Vignesh',
  'Janani', 'Manoj', 'Subiksha', 'Rohith', 'Priya', 'Arjun', 'Sneha', 'Naveen', 'Gayathri', 'Madhan',
];

const SAMPLE_LAST_NAMES = [
  'Krishnan', 'Subramanian', 'Natarajan', 'Selvam', 'Murugan', 'Sundaram', 'Venkatesh', 'Balasubramanian',
  'Ramasamy', 'Srinivasan', 'Rajan', 'Muthukumar', 'Palani', 'Sivakumar', 'Chandrasekar', 'Shanmugam',
  'Perumal', 'Rajendran', 'Arumugam', 'Nagarajan', 'Ganesan', 'Kathirvel', 'Kannan', 'Manickam',
];

export interface Generated900StudentsBundle {
  students: Array<Omit<StudentRecord, 'createdAt' | 'updatedAt'>>;
  rollIndex: Array<Omit<StudentRollIndex, 'updatedAt'>>;
}

function buildUniqueSampleActivationCode(
  cleanCode: string,
  rollNormalized: string,
  usedCodes: Set<string>
): string {
  const presets: Record<string, string> = {
    'AI&ML24-01': 'AIML-4821',
    'CS25-02': 'CS-7392',
    'N&D25-05': 'ND-5519',
    'TAM26-01': 'TAM-3014',
  };
  const preset = presets[rollNormalized];
  if (preset && !usedCodes.has(preset)) {
    usedCodes.add(preset);
    return preset;
  }

  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let hash = 2166136261;
  for (let i = 0; i < rollNormalized.length; i++) {
    hash ^= rollNormalized.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }

  const prefix = cleanCode.slice(0, 4) || 'STU';
  let attempt = 0;
  while (true) {
    let n = (hash + attempt * 2654435761) >>> 0;
    let suffix = '';
    for (let k = 0; k < 4; k++) {
      suffix += alphabet[n % alphabet.length];
      n = Math.floor(n / alphabet.length) || ((n + k + 7) >>> 0);
    }
    const candidate = `${prefix}-${suffix}`;
    if (!usedCodes.has(candidate)) {
      usedCodes.add(candidate);
      return candidate;
    }
    attempt++;
  }
}

export function generate900SampleStudents(
  departments: Array<Omit<Department, 'createdAt' | 'updatedAt'>> = INITIAL_DEPARTMENTS
): Generated900StudentsBundle {
  const students: Array<Omit<StudentRecord, 'createdAt' | 'updatedAt'>> = [];
  const rollIndex: Array<Omit<StudentRollIndex, 'updatedAt'>> = [];
  const usedCodes = new Set<string>();

  const admissionYears = ['24', '25', '26'] as const;
  const yearLabels: Record<(typeof admissionYears)[number], string> = {
    '24': 'III Year',
    '25': 'II Year',
    '26': 'I Year',
  };

  let nameCursor = 0;

  for (const dept of departments) {
    const cleanCode = dept.code.replace(/[^A-Z0-9]/g, '');
    for (const admYear of admissionYears) {
      for (let serial = 1; serial <= 20; serial++) {
        const serialStr = String(serial).padStart(2, '0');
        const rollNumber = `${dept.code}${admYear}-${serialStr}`;
        const rollNormalized = normalizeRollNumber(rollNumber);
        const docId = toFirestoreSafeId(rollNormalized);
        const authEmail = rollToSyntheticAuthEmail(rollNumber);

        const isSampleBorrowedDemo = rollNormalized === 'AI&ML24-01';
        const firstName = isSampleBorrowedDemo
          ? 'Ananya'
          : SAMPLE_FIRST_NAMES[nameCursor % SAMPLE_FIRST_NAMES.length];
        const lastName = isSampleBorrowedDemo
          ? 'Krishnan'
          : SAMPLE_LAST_NAMES[(nameCursor * 7 + serial) % SAMPLE_LAST_NAMES.length];
        nameCursor++;

        const activationCode = buildUniqueSampleActivationCode(cleanCode, rollNormalized, usedCodes);
        const slug = `${firstName.toLowerCase()}.${cleanCode.toLowerCase()}${admYear}${serialStr}`;

        students.push({
          id: docId,
          rollNumber,
          rollNormalized,
          fullName: `${firstName} ${lastName} (Sample)`,
          departmentId: dept.id,
          departmentName: dept.name,
          admissionYear: admYear,
          serialNumber: serialStr,
          authEmail,
          collegeEmail: `${slug}@college.edu`,
          year: yearLabels[admYear],
          activationCode,
          activated: false,
          uid: '',
          passwordHash: '',
          activeBorrowCount: isSampleBorrowedDemo ? 1 : 0,
          activeBorrowId: isSampleBorrowedDemo ? 'TX_SAMPLE_001' : '',
          isSampleData: true,
        });

        rollIndex.push({
          id: docId,
          rollNormalized,
          departmentId: dept.id,
          activated: false,
          isSampleData: true,
        });
      }
    }
  }

  return { students, rollIndex };
}
