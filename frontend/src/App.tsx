import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import logo from './assets/logo/logo.png'
import { AskPage } from './features/ask/AskPage'
import { ChatHelper } from './features/ask/ChatHelper'
import { ChatContext, useChatState } from './features/ask/useChat'
import { CheckInPage } from './features/checkin/CheckInPage'
import { DocumentPage } from './features/documents/DocumentPage'
import { DocumentsPage } from './features/documents/DocumentsPage'
import { HistoryPage } from './features/history/HistoryPage'
import { DashboardPage } from './features/home/DashboardPage'
import { CardPage } from './features/profile/CardPage'
import { LandingPage } from './features/home/LandingPage'
import { ResultsPage } from './features/results/ResultsPage'
import { LetterPage } from './features/story/LetterPage'
import { clearDraft } from './features/story/useDraft'
import { StripsPage } from './features/strips/StripsPage'
import { DoctorPage } from './features/visit/DoctorPage'
import { VisitPage } from './features/visit/VisitPage'
import { Motion } from './Motion'
import { PinPage } from './PinPage'
import { PIN_NEEDED } from './shared/api'
import { Icon, type IconName } from './shared/Icon'
import { PLACES } from './shared/places'
import { Roll } from './shared/Roll'
import { SignOut } from './SignIn'
import { useDay } from './useDay'
import { useSignIn } from './useSignIn'

// The menu at the top, the same on every page and the same as the bar on a phone.
const PAGES = [
  { to: '/dashboard', name: 'Home' },
  { to: '/medicines', name: 'Medicines' },
  { to: '/papers', name: 'Papers' },
  { to: '/visit', name: 'My visit' },
]

// The bar at the bottom of a phone or tablet: always in view. The menu button at the top has the rest.
const BAR: { to: string; name: string; icon: IconName }[] = [
  { to: '/dashboard', name: 'Home', icon: 'home' },
  { to: '/medicines', name: 'Medicines', icon: 'pill' },
  { to: '/ask', name: 'Ask', icon: 'chat' },
  { to: '/papers', name: 'Papers', icon: 'paper' },
  { to: '/visit', name: 'My visit', icon: 'calendar' },
]

function Bar() {
  return (
    <nav className="bar" aria-label="Quick menu">
      {BAR.map((b) => <NavLink key={b.to} to={b.to} className={b.to === '/ask' ? 'bar-ask' : ''}><Icon name={b.icon} />{b.name}</NavLink>)}
    </nav>
  )
}

const RESULTS = { to: '/results', icon: 'chart', name: 'My results' } as const
const MENU = [
  { name: 'Every day', places: ['/ask', '/today'] },
  { name: 'My records', places: ['/papers', '/results', '/card', '/history'] },
  { name: 'To share', places: ['/visit/sheet', '/letter'] },
].map((group) => ({ ...group, places: group.places.map((to) => [...PLACES, RESULTS].find((p) => p.to === to)!) }))

function MenuLinks({ isSmall = false, onPick }: { isSmall?: boolean; onPick?: () => void }) {
  return MENU.map((group) => (
    <div key={group.name} style={{ flexGrow: group.places.length }}>
      <p>{group.name}</p>
      {group.places.map((p) => <NavLink key={p.to} to={p.to} onClick={onPick} title={isSmall ? p.name : undefined}><span className="tile-icon"><Icon name={p.icon} /></span><span className={isSmall ? 'visually-hidden' : undefined}>{p.name}</span></NavLink>)}
    </div>
  ))
}

/** Closed, it stays as a slim strip of icons, so she can always see where to open it again. On a computer, on every page but Home, which shows the same places as cards. */
function SideMenu({ isOpen, onToggle }: { isOpen: boolean; onToggle: () => void }) {
  return (
    <nav className={isOpen ? 'side' : 'side is-small'} aria-label="All pages">
      <button className="side-button" aria-label={isOpen ? 'Close this menu' : 'Open the menu'} aria-expanded={isOpen} onClick={onToggle}>
        <Icon name="menu" />{!isOpen && 'Menu'}
      </button>
      <MenuLinks isSmall={!isOpen} />
    </nav>
  )
}

/** The same menu on a phone or tablet. It slides over the page, and the browser closes it on Escape or a press outside. */
function PhoneMenu() {
  const menu = useRef<HTMLElement>(null)
  return (
    <nav className="side phone-side" id="phone-menu" popover="auto" ref={menu} aria-label="Menu">
      <button className="side-button" aria-label="Close this menu" popoverTarget="phone-menu" popoverTargetAction="hide"><Icon name="menu" /></button>
      <MenuLinks onPick={() => menu.current?.hidePopover?.()} />
    </nav>
  )
}

function Logo() {
  return <img className="brand" src={logo} alt="MedEase" width="760" height="175" />
}

function Header() {
  return (
    <header className="top">
      <button className="menu-button" popoverTarget="phone-menu"><Icon name="menu" />Menu</button>
      <Link to="/dashboard" aria-label="MedEase, go home"><Logo /></Link>
      <nav aria-label="Main">
        {PAGES.map((page) => <NavLink key={page.to} to={page.to}>{page.name}</NavLink>)}
        <NavLink className="pill pill-navy" to="/ask"><Roll>Ask</Roll></NavLink>
        <Link to="/sign-out">Sign out</Link>
      </nav>
    </header>
  )
}

const FOOTER = [
  { name: 'My health', links: [['/medicines', 'My medicines'], ['/papers', 'My papers'], ['/results', 'My results'], ['/card', 'My health card']] },
  { name: 'Help', links: [['/ask', 'Ask a question'], ['/visit', 'My next visit'], ['/visit/sheet', 'Page for my doctor'], ['/sign-out', 'Sign out']] },
  { name: 'About me', links: [['/today', 'How are you today?'], ['/history', 'My history'], ['/letter', 'Letter to my daughter']] },
]

// Before sign-in: parts of the opening page, and nothing from her records.
const OPENING = [['/#what', 'What it can do'], ['/#how', 'How it works'], ['/#safe', 'Careful with your health'], ['/#questions', 'Your questions, answered']]
const PROMISES = [
  { name: 'It helps you', lines: ['Understand your papers', 'Know your medicines', 'Check an old strip', 'Get ready for a visit'] },
  { name: 'Our promise', lines: ['Works without internet', 'Your papers stay with you', 'Always shows the source', 'Never tells you to change a medicine'] },
]

function Footer({ isOpening = false }: { isOpening?: boolean }) {
  return (
    <footer>
      <div className="footer-columns">
        <div className="footer-about">
          <span><Logo /></span>
          <p>Your health papers, made clear. Private, and only for you.</p>
        </div>
        {isOpening && (
          <>
            <nav aria-label="On this page">
              <h2>On this page</h2>
              {OPENING.map(([to, name]) => <Link key={to} to={to}>{name}</Link>)}
            </nav>
            {PROMISES.map((group) => (
              <div key={group.name}>
                <h2>{group.name}</h2>
                <ul>{group.lines.map((line) => <li key={line}><Icon name="check" />{line}</li>)}</ul>
              </div>
            ))}
          </>
        )}
        {!isOpening && FOOTER.map((group) => (
          <nav key={group.name} aria-label={group.name}>
            <h2>{group.name}</h2>
            {group.links.map(([to, name]) => <Link key={to} to={to}>{name}</Link>)}
          </nav>
        ))}
      </div>
      <div className="credit">
        <p>A demo with a fictional patient. Not medical advice.</p>
        <p>© 2026 MedEase. Designed &amp; Developed by <strong>Gungun Kumari</strong></p>
      </div>
    </footer>
  )
}

export function App() {
  const [isLocked, setIsLocked] = useState(false)
  // Kept as the page visit it was opened on, so pressing a link in the helper shows the new page.
  const [helperAt, setHelperAt] = useState('')
  const closeHelper = useCallback(() => setHelperAt(''), [])
  // shortcut: opening or reloading the app shows the side menu again, save the choice if she closes it every time.
  const [isMenuOpen, setIsMenuOpen] = useState(true)
  const chat = useChatState()
  const location = useLocation()
  const { pathname, hash } = location
  const isHelperOpen = helperAt === location.key
  const navigate = useNavigate()
  const day = useDay()
  const [isSignedIn, rememberSignIn] = useSignIn()
  const signIn = (to: string) => {
    rememberSignIn(true)
    navigate(to)
  }
  const { clear } = chat
  const signOut = useCallback(() => {
    clear()
    clearDraft()
    rememberSignIn(false)
  }, [clear, rememberSignIn])

  useEffect(() => {
    const lock = () => setIsLocked(true)
    window.addEventListener(PIN_NEEDED, lock)
    return () => window.removeEventListener(PIN_NEEDED, lock)
  }, [])

  useEffect(() => {
    // Braces matter: newer browsers return a value here, and React would call it as a cleanup.
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView()
    else window.scrollTo({ top: 0, behavior: 'instant' })
  }, [location, hash, isSignedIn])

  // Without signing in, every address opens the first page.
  if (!isSignedIn && pathname !== '/') return <Navigate to="/" replace />
  if (pathname === '/') return (
    <>
      <header className="top top-plain"><Logo /></header>
      <main id="content" className="landing"><LandingPage onSignIn={signIn} /></main>
      <Footer isOpening />
      <Motion />
    </>
  )
  if (isLocked) return <PinPage onUnlock={() => setIsLocked(false)} />

  return (
    <ChatContext value={chat}>
      <a className="skip" href="#content">Skip to the page</a>
      <Header />
      <PhoneMenu />
      {pathname !== '/dashboard' && <SideMenu isOpen={isMenuOpen} onToggle={() => setIsMenuOpen(!isMenuOpen)} />}
      <main id="content" tabIndex={-1} className="page">
        <Routes>
          {/* On a new day these three start again, so yesterday is never shown, or saved over, as today. */}
          <Route path="/today" element={<CheckInPage key={day} />} />
          <Route path="/card" element={<CardPage />} />
          <Route path="/letter" element={<LetterPage />} />
          <Route path="/dashboard" element={<DashboardPage key={day} />} />
          <Route path="/medicines" element={<StripsPage />} />
          <Route path="/ask" element={<AskPage />} />
          <Route path="/papers" element={<DocumentsPage />} />
          <Route path="/papers/:id" element={<DocumentPage key={pathname} />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/visit" element={<VisitPage />} />
          <Route path="/visit/sheet" element={<DoctorPage key={day} />} />
          <Route path="/results" element={<ResultsPage />} />
          <Route path="/sign-out" element={<SignOut onSignOut={signOut} />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </main>
      <Footer />
      <Bar />
      {pathname !== '/ask' && (
        <button className="helper-button primary" aria-label="Chat" aria-expanded={isHelperOpen} onClick={() => setHelperAt(location.key)}><span className="helper-face"><Icon name="help" /></span></button>
      )}
      {isHelperOpen && <ChatHelper onClose={closeHelper} />}
    </ChatContext>
  )
}
