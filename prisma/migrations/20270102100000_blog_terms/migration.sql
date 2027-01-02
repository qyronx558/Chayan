-- Terms that articles link to the page that explains them.
CREATE TABLE IF NOT EXISTS "BlogTerm" (
    "id" TEXT NOT NULL,
    "term" TEXT NOT NULL,
    "aliases" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "meaning" TEXT NOT NULL,
    "postId" TEXT,
    "topicId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BlogTerm_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "BlogTerm_term_key" ON "BlogTerm"("term");
CREATE INDEX IF NOT EXISTS "BlogTerm_postId_idx" ON "BlogTerm"("postId");
CREATE INDEX IF NOT EXISTS "BlogTerm_topicId_idx" ON "BlogTerm"("topicId");
ALTER TABLE "BlogTerm" DROP CONSTRAINT IF EXISTS "BlogTerm_postId_fkey";
ALTER TABLE "BlogTerm" ADD CONSTRAINT "BlogTerm_postId_fkey" FOREIGN KEY ("postId") REFERENCES "BlogPost"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "BlogTerm" DROP CONSTRAINT IF EXISTS "BlogTerm_topicId_fkey";
ALTER TABLE "BlogTerm" ADD CONSTRAINT "BlogTerm_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "BlogCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- The main terms of the existing articles. A term is left out where its article does not exist.
INSERT INTO "BlogTerm" ("id", "term", "aliases", "meaning", "postId", "updatedAt")
SELECT seed."id", seed."term", seed."aliases", seed."meaning", post."id", CURRENT_TIMESTAMP
FROM (VALUES
  ('term_repo_rate', 'Repo rate', ARRAY[]::TEXT[], 'The interest rate at which the RBI lends money to banks. Loan and deposit rates tend to follow it.', 'repo-rate-6-percent-rbi-hike-emi-fd'),
  ('term_emi', 'EMI', ARRAY['Equated monthly instalment']::TEXT[], 'The fixed amount that you pay each month to repay a loan.', 'repo-rate-6-percent-home-loan-emi-rise-examples'),
  ('term_dearness_allowance', 'Dearness allowance', ARRAY['DA']::TEXT[], 'A part of government pay and pension that rises with prices.', 'da-hike-january-2027-67-or-68-calculation'),
  ('term_8th_pay_commission', '8th Pay Commission', ARRAY['8th CPC', 'Fitment factor']::TEXT[], 'The body that reviews the pay and pension of central government employees.', '8th-pay-commission-fitment-factor-explained-with-examples'),
  ('term_national_pension_system', 'National Pension System', ARRAY['NPS']::TEXT[], 'A retirement scheme in which the pension depends on how your savings grow.', 'ups-vs-nps-2027-which-pension-new-govt-employee-pick'),
  ('term_unified_pension_scheme', 'Unified Pension Scheme', ARRAY[]::TEXT[], 'A scheme that assures central government employees a fixed share of their pay as pension.', 'ups-vs-nps-2027-which-pension-new-govt-employee-pick'),
  ('term_new_tax_regime', 'New tax regime', ARRAY['Old tax regime']::TEXT[], 'India has two sets of income tax rules: one with lower rates, and one with more deductions.', 'old-vs-new-tax-regime-fy-2026-27-break-even-by-salary'),
  ('term_house_rent_allowance', 'House rent allowance', ARRAY['HRA']::TEXT[], 'A part of your salary for rent. Some of it can be free of tax under the old tax regime.', 'investment-proof-2026-27-form-124-hra-80c-checklist'),
  ('term_section_80c', 'Section 80C', ARRAY['80C']::TEXT[], 'A tax deduction for certain savings and payments under the old tax regime.', 'investment-proof-2026-27-form-124-hra-80c-checklist'),
  ('term_itr_u', 'ITR-U', ARRAY['Updated return', 'Belated return']::TEXT[], 'Ways to file an income tax return after the normal last date.', 'belated-itr-last-date-31-dec-2026-belated-vs-revised-vs-itr-u'),
  ('term_public_provident_fund', 'Public Provident Fund', ARRAY['PPF']::TEXT[], 'A long-term savings scheme of the government with tax benefits.', 'small-savings-rates-jan-mar-2027-ppf-ssy-after-repo-hike'),
  ('term_sukanya_samriddhi', 'Sukanya Samriddhi', ARRAY['Small savings schemes']::TEXT[], 'Savings schemes whose interest rates the government reviews every quarter.', 'small-savings-rates-jan-mar-2027-ppf-ssy-after-repo-hike'),
  ('term_credit_score', 'Credit score', ARRAY['CIBIL score']::TEXT[], 'A number that tells lenders how well you have repaid loans and cards.', 'credit-score-updates-4-times-a-month-what-it-means-2027'),
  ('term_kv_cache', 'KV cache', ARRAY['KV caching', 'Key-value cache']::TEXT[], 'Memory in which a language model keeps earlier words, so that it need not read them again.', 'kv-cache-explained-why-long-ai-chats-need-gpu-memory'),
  ('term_mixture_of_experts', 'Mixture of experts', ARRAY['Mixture-of-experts', 'MoE']::TEXT[], 'A model design in which only a few parts of the network work on each word.', 'mixture-of-experts-explained-how-llm-routers-pick-experts'),
  ('term_lora', 'LoRA', ARRAY['Low-Rank Adaptation']::TEXT[], 'A cheap way to train a large model for a new task by changing a very small part of it.', 'lora-explained-fine-tune-llms-by-training-0-39-percent-of-a-layer'),
  ('term_quantization', 'Quantization', ARRAY['Quantisation']::TEXT[], 'Storing a model''s numbers with fewer bits, so that it needs less memory.', 'llm-quantization-explained-fp16-to-4-bit-nvfp4-awq'),
  ('term_flashattention', 'FlashAttention', ARRAY['Flash attention']::TEXT[], 'A faster way to run attention, the step in which a language model relates words to each other.', 'flashattention-explained-how-llms-make-attention-fast-on-gpus'),
  ('term_speculative_decoding', 'Speculative decoding', ARRAY[]::TEXT[], 'A small model guesses the next words and a large model checks them, which saves time.', 'speculative-decoding-explained-how-llms-generate-text-faster'),
  ('term_vector_database', 'Vector database', ARRAY['Vector databases', 'HNSW']::TEXT[], 'A database that finds items by similar meaning instead of matching words.', 'vector-databases-explained-how-hnsw-search-works'),
  ('term_kubernetes', 'Kubernetes', ARRAY[]::TEXT[], 'Software that runs and repairs programs across many computers.', 'kubernetes-architecture-explained-v1-38-gpus'),
  ('term_ai_agent', 'AI agent', ARRAY['AI agents', 'Model Context Protocol']::TEXT[], 'An AI system that uses tools and works in steps to finish a task.', 'how-ai-agents-work-agent-loop-tool-calling-mcp'),
  ('term_pm_internship_scheme', 'PM Internship Scheme', ARRAY['PMIS']::TEXT[], 'A government scheme that offers young people paid internships in large companies.', 'pm-internship-scheme-2027-rs-9000-stipend-new-rules'),
  ('term_apprenticeship', 'Apprenticeship', ARRAY['Apprentice', 'Apprentices', 'Apprenticeships', 'NATS', 'NAPS']::TEXT[], 'Paid training at a workplace for a fixed period.', 'apprentice-stipend-2026-nats-vs-naps-rates-how-to-apply'),
  ('term_universal_account_number', 'Universal Account Number', ARRAY['UAN']::TEXT[], 'One number that joins all your provident fund accounts.', 'first-job-checklist-2027-uan-appointment-letter-tax-forms'),
  ('term_provident_fund', 'Provident fund', ARRAY['EPF', 'PF']::TEXT[], 'Retirement savings that you and your employer pay into every month.', 'offer-letter-2027-50-percent-wage-rule-rs-25000-pf-ceiling'),
  ('term_gratuity', 'Gratuity', ARRAY[]::TEXT[], 'A payment from your employer for your years of service when you leave.', 'fixed-term-job-gratuity-rights-under-labour-codes'),
  ('term_labour_codes', 'Labour codes', ARRAY['Labour code']::TEXT[], 'Four laws that set the rules for pay, safety, social security and disputes at work in India.', 'resigning-2027-final-salary-2-days-labour-codes'),
  ('term_applicant_tracking_system', 'Applicant tracking system', ARRAY['ATS']::TEXT[], 'Software that companies use to collect and sort job applications.', 'ats-resume-for-freshers-2027-how-screening-works-what-to-fix'),
  ('term_cuet', 'CUET', ARRAY['CUET UG']::TEXT[], 'The common entrance test for many universities in India.', 'du-admission-2027-best-of-three-cuet-rule-subject-choice'),
  ('term_jee_main', 'JEE Main', ARRAY[]::TEXT[], 'The national entrance test for engineering colleges.', 'jee-main-2027-session-1-city-slip-date-3-week-final-plan'),
  ('term_neet', 'NEET', ARRAY['NEET UG', 'NEET-UG']::TEXT[], 'The national entrance test for medical colleges.', 'neet-2027-cbt-mode-how-to-switch-from-omr-to-computer-tests'),
  ('term_gate', 'GATE', ARRAY[]::TEXT[], 'An exam for postgraduate engineering courses and some public sector jobs.', 'gate-2027-revision-plan-36-days-to-the-6-february-exam'),
  ('term_active_recall', 'Active recall', ARRAY['Spaced revision', 'Spaced repetition']::TEXT[], 'Study methods that ask you to remember, again and again over time, instead of rereading.', 'active-recall-spaced-revision-board-exams-2027'),
  ('term_competency_based_questions', 'Competency-based questions', ARRAY['Competency based questions']::TEXT[], 'Exam questions that ask you to use an idea instead of repeating it.', 'cbse-class-12-2027-how-to-ace-50-percent-competency-based-questions'),
  ('term_upsc_civil_services', 'UPSC Civil Services', ARRAY['Civil Services Examination', 'UPSC CSE']::TEXT[], 'The exam for the IAS, IPS and other central services.', 'upsc-calendar-2027-cse-form-13-jan-every-exam-date'),
  ('term_rrb_group_d', 'RRB Group D', ARRAY[]::TEXT[], 'A railway recruitment exam for entry-level posts.', 'rrb-group-d-2027-35600-posts-apply-5-jan-to-3-feb'),
  ('term_ssc_cgl', 'SSC CGL', ARRAY[]::TEXT[], 'An exam for graduate posts in central government offices.', 'ssc-cgl-2026-out-12256-vacancies'),
  ('term_air_quality_index', 'Air Quality Index', ARRAY['AQI']::TEXT[], 'A number that shows how clean or polluted the air is.', 'smog-season-guide-how-to-read-aqi-and-plan-your-day'),
  ('term_cold_wave', 'Cold wave', ARRAY[]::TEXT[], 'A spell of unusually low temperatures, for which the weather department gives warnings.', 'cold-wave-safety-what-imd-warnings-mean-how-to-stay-warm'),
  ('term_phishing', 'Phishing', ARRAY['Digital arrest']::TEXT[], 'Tricks that scammers use to get your money, passwords or OTP.', 'scam-proof-your-phone-2027-30-minute-safety-checklist'),
  ('term_digital_detox', 'Digital detox', ARRAY[]::TEXT[], 'A planned break from your phone and social media.', 'digital-detox-plan-2027-14-day-phone-reset-for-students')
) AS seed("id", "term", "aliases", "meaning", "postSlug")
JOIN "BlogPost" AS post ON post."slug" = seed."postSlug"
ON CONFLICT DO NOTHING;
