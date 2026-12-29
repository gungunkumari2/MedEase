import { useEffect } from 'react'
import care from './assets/pictures/care.svg'
import { Icon, type IconName } from './shared/Icon'
import { Roll } from './shared/Roll'

// Each one signs her in and opens that page.
const TILES: { to: string; icon: IconName; name: string }[] = [
  { to: '/medicines', icon: 'pill', name: 'Medicines' },
  { to: '/papers', icon: 'paper', name: 'Papers' },
  { to: '/visit', icon: 'calendar', name: 'Visits' },
]

export function SignIn({ onSignIn }: { onSignIn: (to: string) => void }) {
  return (
    <section className="hero signin">
      <div className="signin-words">
        <h1>Welcome, <span>Maya</span></h1>
        <p>Your health papers, made clear.</p>
        <ul>
          <li>Simple words and big buttons</li>
          <li>Private, and only for you</li>
        </ul>
      </div>
      <div className="signin-card">
        <div className="signin-art"><img src={care} alt="" /></div>
        <h2>Everything is ready for you</h2>
        <ul>
          {TILES.map(({ to, icon, name }) => (
            <li key={to}><button onClick={() => onSignIn(to)}><span className="tile-icon"><Icon name={icon} /></span>{name}</button></li>
          ))}
        </ul>
        <button className="primary" onClick={() => onSignIn('/dashboard')}><Roll>Sign in as Maya</Roll><Icon name="arrow" /></button>
        <small>No password needed. Maya is a made-up patient.</small>
      </div>
    </section>
  )
}

export function SignOut({ onSignOut }: { onSignOut: () => void }) {
  useEffect(onSignOut, [onSignOut])
  return null
}
