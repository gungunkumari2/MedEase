import { Link } from 'react-router-dom'
import desk from '../../assets/pictures/desk.svg'
import helix from '../../assets/pictures/helix.svg'
import { ScrollFill } from './ScrollFill'
import { Icon } from '../../shared/Icon'
import { Roll } from '../../shared/Roll'
import { OriginTag } from '../../shared/ui'
import { SignIn } from '../../SignIn'

const FEATURES = [
  { tag: 'At home', name: 'Check a strip', text: 'Type the name on an old strip. See if your papers still list it, or say it was stopped.' },
  { tag: 'Works offline', name: 'Ask your papers', text: 'Press a ready question or write your own. Every answer shows where it came from.', isFeatured: true },
  { tag: 'PDF', name: 'Read any paper', text: 'Have a visit note or report explained in plain words, or add a new one.' },
  { tag: 'Over time', name: 'See your results', text: 'Blood sugar, cholesterol and blood pressure, from one visit to the next.' },
]

const STATEMENT =
  'Health papers use hard words. MedEase reads yours, puts them into everyday words, ' +
  'and shows the exact line it used. It helps you know your medicines, follow your results and get ' +
  'ready to talk with your doctor.'

const STEPS = [
  { tag: 'Step 1', name: 'You ask', text: 'Type a question in your own words, or type the name on a strip.' },
  { tag: 'Step 2', name: 'It finds the page', text: 'MedEase looks through your papers for the parts that match your question.' },
  { tag: 'Step 3', name: 'It checks itself', text: 'The answer is compared with your paper. If it can’t be trusted, you see the paper’s own words.' },
  { tag: 'Step 4', name: 'You see the source', text: 'You see which paper it came from, and can open it.' },
]

const FAQ = [
  {
    q: 'Is my health information private?',
    a: 'Yes. Your papers and notes stay on your own computer, and so does the AI helper. Nothing is sent to an outside service. If you open MedEase on your phone, it uses only your own Wi-Fi and asks for a PIN.',
  },
  {
    q: 'Can MedEase tell me which medicine to take?',
    a: 'No. It shows what your papers say and where they say it. Only your doctor can start, stop or change a medicine.',
  },
  {
    q: 'What if my papers don’t have the answer?',
    a: 'MedEase says so. You can save the question and ask it at your next visit.',
  },
  {
    q: 'I am not good with websites. Can I use it?',
    a: 'Yes. Press the round smiling chat button, or “Ask” at the bottom of a phone, on any page. You can press ready questions without typing, and it can show you where things are.',
  },
  {
    q: 'Can I add a new paper?',
    a: 'Yes. Open Papers and choose a PDF. MedEase shows you what it found, and nothing changes in your records until you say it matches.',
  },
  {
    q: 'Can the helper make a mistake?',
    a: 'Yes. That is why each answer shows the part of your paper it came from. If something looks wrong, trust the paper and ask your doctor.',
  },
]

/**
 * The first page: she signs in here, on the first screen. What MedEase is comes below it.
 * It has no health facts and no links into her records, because it opens before the sign-in and the PIN.
 */
export function LandingPage({ onSignIn }: { onSignIn: (to: string) => void }) {
  return (
    <>
      <SignIn onSignIn={onSignIn} />
      <Link className="explore" to="/#more">Scroll to explore <Icon name="arrow" /></Link>

      <section id="more">
        <div className="stats">
          <div className="stat stat-helix">
            <strong>Private</strong>
            <span>and it works offline</span>
            <small>No internet needed. Your papers are never sent to anyone.</small>
          </div>
          <div className="stat stat-example">
            <b>One question, one clear answer</b>
            <p className="asked">Is this old strip still in my papers?</p>
            <div className="answer">
              <p>Your papers say this medicine was stopped.</p>
              <OriginTag origin="document" />
            </div>
            <small>An example, not a real record</small>
          </div>
          <div className="stat stat-cells">
            <strong>Every answer</strong>
            <span>shows the paper it came from</span>
            <small>If your papers don’t say, it tells you</small>
          </div>
        </div>
      </section>

      <section className="intro">
        <p>What is MedEase? A helper for the papers you bring home from the clinic.</p>
        <div>
          <ScrollFill>{STATEMENT}</ScrollFill>
          <Link className="pill" to="/#how"><Roll byLetter>How it works</Roll></Link>
        </div>
      </section>

      <section className="pair">
        <img src={desk} alt="" />
        <div className="photo-card gradient">
          <strong>Papers it can read</strong>
          <p>PDF papers with typed text. A photo or scan can’t be read yet.</p>
          <span className="chips"><i>Visit notes</i><i>Lab reports</i><i>Prescriptions</i><i>Discharge papers</i><i>Leaflets</i></span>
        </div>
      </section>

      <section id="what">
        <h2>Everything in one calm place</h2>
        <div className="services features">
          {FEATURES.map((f) => (
            <div key={f.name} className={f.isFeatured ? 'service featured' : 'service'}>
              <i>{f.tag}</i>
              <strong>{f.name}</strong>
              <span>{f.text}</span>
            </div>
          ))}
        </div>
      </section>

      <section id="how">
        <h2>How it works</h2>
        <ol className="timeline">
          {STEPS.map((s) => (
            <li key={s.name}>
              <i>{s.tag}</i>
              <h3>{s.name}</h3>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="safe">
        <h2>Careful with your health</h2>
        <div className="bento">
          <div>
            <div className="photo-card gradient">
              <strong>Private</strong>
              <p>Your papers and questions stay with you. Nothing is sent to an outside service.</p>
              <span className="chips"><i>No account</i><i>Always private</i></span>
            </div>
            <img src={desk} alt="" />
          </div>
          <div>
            <div className="photo-card cells">
              <strong>Honest</strong>
              <p>If your papers don’t say, MedEase tells you so. It does not guess, and you can save the question for your doctor.</p>
              <span className="chips"><i>Shows the source</i><i>Says “I don’t know”</i></span>
            </div>
            <div className="photo-card cells">
              <strong>You stay in charge</strong>
              <p>Facts from a new paper join your records only after you check them. You can write what your papers don’t know.</p>
              <span className="chips"><i>Allergies</i><i>Past illnesses</i><i>Family</i><i>Symptoms</i><i>Habits</i></span>
            </div>
          </div>
          <div>
            <div className="photo-card helix">
              <strong>Not a doctor</strong>
              <p>It never tells you to take, stop or change a medicine. That is for your doctor.</p>
              <span className="chips"><i>No diagnosis</i><i>No dose advice</i></span>
            </div>
            <div className="photo-card visit">
              <strong>Have a visit coming up?</strong>
              <p>See the date, and collect the questions you want to ask.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="story">
        <img src={desk} alt="" />
        <div>
          <h2>Why we made it</h2>
          <p>
            Old strips in the drawer. New papers from the clinic. It is hard to know which one is right.
            MedEase puts them side by side, so you can ask your doctor the right question.
          </p>
        </div>
      </section>

      <section id="questions" className="faq-section">
        <h2>Your questions, answered.</h2>
        <div className="faq">
          {FAQ.map((item, i) => (
            <details key={item.q} name="faq" open={i === 0}>
              <summary>{i + 1}. {item.q}</summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="band">
        <div>
          <h2>A good visit starts with good questions</h2>
          <button className="pill pill-light" onClick={() => onSignIn('/dashboard')}><Roll byLetter>Sign in as Maya</Roll></button>
        </div>
        <img src={helix} alt="" />
      </section>
    </>
  )
}
