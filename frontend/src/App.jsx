import { useEffect, useState } from 'react'
import { api, getSession, saveSession } from './api'

const money = (v) => (v == null ? '-' : `₹${Number(v).toFixed(2)}`)

export default function App() {
  const [session, setSession] = useState(getSession())

  const logout = () => {
    saveSession(null)
    setSession(null)
  }

  return (
    <div className="page">
      <header className="topbar">
        <div className="brand">
          <span className="logo">SS</span> ShopSphere
        </div>
        {session && (
          <div className="who">
            <span className="tag">{session.role}</span>
            <span className="muted">{session.name}</span>
            <button className="link" onClick={logout}>Log out</button>
          </div>
        )}
      </header>

      <main className="content">
        {!session && <Auth onLogin={(s) => { saveSession(s); setSession(s) }} />}
        {session && <Shop session={session} />}
        {session && ['ADMIN', 'MANAGER'].includes(session.role) && <Manage session={session} />}
      </main>

      <footer className="footer muted">
        React → API Gateway → Eureka → Spring Boot microservices
      </footer>
    </div>
  )
}

/* ---------------- Auth ---------------- */

function Auth({ onLogin }) {
  const [mode, setMode] = useState('login')
  const [form, setForm] = useState({ name: '', email: '', password: '', contact: '', role: 'USER' })
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    try {
      if (mode === 'register') {
        await api('/user/add', { method: 'POST', body: form })
      }
      const user = await api('/user/login', {
        method: 'POST',
        body: { email: form.email, password: form.password },
      })
      onLogin(user)
    } catch (err) {
      setMsg({ type: 'error', text: err.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="card narrow">
      <div className="tabs">
        <button className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>Log in</button>
        <button className={mode === 'register' ? 'active' : ''} onClick={() => setMode('register')}>Sign up</button>
      </div>
      <form onSubmit={submit} className="form">
        {mode === 'register' && (
          <label>Name<input required value={form.name} onChange={set('name')} /></label>
        )}
        <label>Email<input type="email" required value={form.email} onChange={set('email')} /></label>
        <label>Password<input type="password" required value={form.password} onChange={set('password')} /></label>
        {mode === 'register' && (
          <>
            <label>Phone (10 digits)<input required value={form.contact} onChange={set('contact')} placeholder="9876543210" /></label>
            <label>Role
              <select value={form.role} onChange={set('role')}>
                <option value="USER">Customer (USER)</option>
                <option value="MANAGER">Store manager (MANAGER)</option>
                <option value="ADMIN">Admin (ADMIN)</option>
              </select>
            </label>
          </>
        )}
        <button className="primary" disabled={busy}>
          {busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}
        </button>
        <Message msg={msg} />
      </form>
      <p className="muted small">UserService issues a JWT on login. It's sent as a Bearer token on every request.</p>
    </div>
  )
}

/* ---------------- Shop (every role) ---------------- */

function Shop({ session }) {
  const [products, setProducts] = useState([])
  const [orders, setOrders] = useState([])
  const [qty, setQty] = useState({})
  const [msg, setMsg] = useState(null)

  const load = async () => {
    try {
      // Products come through UserService → Feign → ProductService (circuit breaker protected)
      const [p, o] = await Promise.all([
        api('/user/allproducts'),
        api(`/user/displayordersbyuserid?userid=${session.id}`),
      ])
      setProducts(p || [])
      setOrders((o || []).sort((a, b) => b.id - a.id))
    } catch (err) {
      setMsg({ type: 'error', text: err.message })
    }
  }

  useEffect(() => {
    load()
    window.addEventListener('products-changed', load)
    return () => window.removeEventListener('products-changed', load)
  }, [])

  const order = async (product) => {
    const quantity = Number(qty[product.id] || 1)
    try {
      // OrderService checks the user and product with Feign (the JWT is forwarded to UserService)
      const o = await api('/order/add', {
        method: 'POST',
        body: { userId: session.id, productId: product.id, quantity },
      })
      setMsg({ type: 'ok', text: `Order #${o.id} placed: ${quantity} × ${product.name} = ${money(o.totalAmount)}` })
      load()
    } catch (err) {
      setMsg({ type: 'error', text: err.message })
    }
  }

  const productName = (id) => products.find((p) => p.id === id)?.name || `Product #${id}`

  return (
    <div className="grid">
      <section className="card wide">
        <div className="row-between">
          <h2>Products</h2>
          <button className="link" onClick={load}>Refresh</button>
        </div>
        <Message msg={msg} />
        {products.length === 0 ? (
          <p className="muted">No products yet{session.role === 'USER' ? '.' : '. Add one below.'}</p>
        ) : (
          <div className="products" style={{ marginTop: 12 }}>
            {products.map((p) => (
              <div className="product" key={p.id}>
                <span className="muted small" style={{ margin: 0 }}>{p.category}</span>
                <span className="name">{p.name}</span>
                <span className="price">{money(p.price)}</span>
                <span className="muted small" style={{ margin: 0 }}>{p.quantity} in stock</span>
                <div className="buy">
                  <input
                    type="number" min="1" value={qty[p.id] || 1}
                    onChange={(e) => setQty({ ...qty, [p.id]: e.target.value })}
                  />
                  <button className="primary" onClick={() => order(p)}>Order</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="card wide">
        <h2>My orders</h2>
        {orders.length === 0 ? <p className="muted">No orders yet.</p> : (
          <table>
            <thead><tr><th>#</th><th>Product</th><th>Qty</th><th>Total</th></tr></thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td>{o.id}</td><td>{productName(o.productId)}</td><td>{o.quantity}</td><td>{money(o.totalAmount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  )
}

/* ---------------- Manage (ADMIN / MANAGER) ---------------- */

function Manage({ session }) {
  const [form, setForm] = useState({ name: '', category: '', price: '', quantity: '' })
  const [users, setUsers] = useState([])
  const [hits, setHits] = useState([])
  const [msg, setMsg] = useState(null)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  useEffect(() => {
    if (session.role === 'ADMIN') {
      api('/user/displayall').then(setUsers).catch((err) => setMsg({ type: 'error', text: err.message }))
    }
  }, [])

  const addProduct = async (e) => {
    e.preventDefault()
    try {
      const p = await api('/product/add', {
        method: 'POST',
        body: { ...form, price: Number(form.price), quantity: Number(form.quantity) },
      })
      setMsg({ type: 'ok', text: `Added ${p.name}.` })
      setForm({ name: '', category: '', price: '', quantity: '' })
      window.dispatchEvent(new Event('products-changed'))
    } catch (err) {
      setMsg({ type: 'error', text: err.message })
    }
  }

  // Hits /product/instance through the gateway a few times to show round-robin load balancing
  const testLoadBalancer = async () => {
    const results = []
    for (let i = 0; i < 4; i++) {
      try { results.push(await api('/product/instance')) } catch (err) { results.push(err.message) }
    }
    setHits(results)
  }

  return (
    <div className="grid" style={{ marginTop: 20 }}>
      <section className="card">
        <h2>Add a product</h2>
        <form onSubmit={addProduct} className="form">
          <label>Name<input required value={form.name} onChange={set('name')} /></label>
          <label>Category<input required value={form.category} onChange={set('category')} /></label>
          <label>Price (₹)<input required type="number" min="1" step="0.01" value={form.price} onChange={set('price')} /></label>
          <label>Stock<input required type="number" min="0" value={form.quantity} onChange={set('quantity')} /></label>
          <button className="primary">Add product</button>
          <Message msg={msg} />
        </form>
      </section>

      <section className="card">
        <h2>Load balancer check</h2>
        <p className="muted">Calls ProductService 4 times through the gateway. With 2 replicas, the instance alternates.</p>
        <button className="primary" onClick={testLoadBalancer}>Call /product/instance</button>
        {hits.map((h, i) => <p className="lb" key={i}>{i + 1}. {h}</p>)}
      </section>

      {session.role === 'ADMIN' && (
        <section className="card wide">
          <h2>Users</h2>
          <table>
            <thead><tr><th>#</th><th>Name</th><th>Email</th><th>Phone</th><th>Role</th></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>{u.id}</td><td>{u.name}</td><td>{u.email}</td><td>{u.contact}</td>
                  <td><span className={`status status-${u.role.toLowerCase()}`}>{u.role}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  )
}

function Message({ msg }) {
  if (!msg) return null
  return <p className={`msg ${msg.type}`}>{msg.text}</p>
}
