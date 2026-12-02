import './FormDownloads.css'

const FORMS = [
  { name: 'Membership Application Form', note: 'Individual, SHG and JLG members', file: 'membership-application.pdf' },
  { name: 'KYC Form', note: 'Know Your Customer profile', file: 'kyc-form.pdf' },
  { name: 'Account Opening Form', note: 'Fixed, recurring and current deposit', file: 'account-opening-form.pdf' },
  { name: 'Deposit Form', note: 'Deposit receipt and renewal', file: 'deposit-form.pdf' },
]

export default function FormDownloads() {
  return (
    <div className="form-downloads">
      <div className="form-downloads-head">
        <h3>Download Forms</h3>
        <p>Print, fill in and submit at your nearest branch.</p>
      </div>
      <ul>
        {FORMS.map((f) => (
          <li key={f.file}>
            <a href={`${import.meta.env.BASE_URL}forms/${f.file}`} download={f.file}>
              <span className="form-downloads-ico" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <b>PDF</b>
              </span>
              <span className="form-downloads-text">
                <strong>{f.name}</strong>
                <small>{f.note}</small>
              </span>
              <span className="form-downloads-go">
                Download now
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}
