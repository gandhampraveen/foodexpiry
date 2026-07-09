import React, { useState, useEffect } from 'react';
import './App.css';
import BarcodeScanner from './BarcodeScanner';

function App() {
  const [user, setUser] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [foods, setFoods] = useState([]);
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [expiryInput, setExpiryInput] = useState('');
  const [scanResult, setScanResult] = useState(null);

  const API_URL = 'http://localhost:5000';

  // Login handler
  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: email, password })
      });
      
      if (!response.ok) {
        const error = await response.json();
        alert('Login failed: ' + (error.error || 'Invalid credentials'));
        setLoading(false);
        return;
      }
      
      const data = await response.json();
      if (data.token) {
        setUser({ token: data.token, username: data.user.username });
        localStorage.setItem('token', data.token);
        setEmail('');
        setPassword('');
        fetchFoods(data.token);
      } else {
        alert('Login failed: No token received');
      }
    } catch (error) {
      console.error('Login error:', error);
      alert('Login failed: ' + error.message);
    }
    setLoading(false);
  };

  // Fetch foods
  const fetchFoods = async (token) => {
    try {
      const response = await fetch(`${API_URL}/api/food-items`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await response.json();
      setFoods(data);
    } catch (error) {
      console.error('Fetch error:', error);
    }
  };

  // Add food handler
  const handleAddFood = async (e) => {
    e && e.preventDefault();
    const token = user?.token || localStorage.getItem('token');
    if (!token) return alert('Please login first');
    if (!name || !barcodeInput || !expiryInput) return alert('All fields required');

    try {
      const resp = await fetch(`${API_URL}/api/food-items`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ name, barcode: barcodeInput, expiry_date: expiryInput })
      });

      if (!resp.ok) {
        const err = await resp.json();
        return alert('Error: ' + (err.error || 'Could not add'));
      }

      await resp.json();
      setName(''); setBarcodeInput(''); setExpiryInput('');
      fetchFoods(token);
    } catch (err) {
      console.error(err);
      alert('Add failed');
    }
  };

  // Logout handler
  const handleLogout = () => {
    setUser(null);
    setFoods([]);
    localStorage.removeItem('token');
  };

  // Check token on mount and request notification permission
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      setUser({ token, username: 'User' });
      fetchFoods(token);
    }

    if (window.Notification && Notification.permission !== 'granted') {
      Notification.requestPermission();
    }

    // Suppress benign play() interruption errors from html5-qrcode
    const handleRejection = (event) => {
      if (event.reason && (
        (event.reason.message && event.reason.message.includes('play() request was interrupted')) ||
        (event.reason.name === 'AbortError' && event.reason.message && event.reason.message.includes('play'))
      )) {
        event.preventDefault();
        console.warn('Suppressed benign play() interruption promise rejection:', event.reason);
      }
    };
    const handleError = (event) => {
      if ((event.error && event.error.message && event.error.message.includes('play() request was interrupted')) ||
          (event.message && event.message.includes('play() request was interrupted'))) {
        event.preventDefault();
        console.warn('Suppressed play interruption error:', event.error || event.message);
      }
    };
    window.addEventListener('unhandledrejection', handleRejection);
    window.addEventListener('error', handleError);
    return () => {
      window.removeEventListener('unhandledrejection', handleRejection);
      window.removeEventListener('error', handleError);
    };
  }, []);

  const handleScannedItem = (result) => {
    if (!result) return;

    if (result.added && result.item) {
      const item = result.item;
      setScanResult({
        message: `Scanned & Added: ${item.name} (Expires: ${item.expiry_date}, ${item.daysUntil}d remaining)`,
        type: item.daysUntil <= 2 ? 'warning' : 'success',
        item,
      });
      // Refresh the foods list to show the newly added item immediately
      const token = user?.token || localStorage.getItem('token');
      if (token) fetchFoods(token);
    } else {
      // Unknown barcode
      setScanResult({
        message: `Scanned barcode: "${result.barcode}" (unknown). Please type food name and select expiry date below to add it.`,
        type: 'error',
      });
      setBarcodeInput(result.barcode || '');
      setName('');
      // Set a default expiry of today + 7 days
      const defaultExp = new Date();
      defaultExp.setDate(defaultExp.getDate() + 7);
      const yyyy = defaultExp.getFullYear();
      const mm = String(defaultExp.getMonth() + 1).padStart(2, '0');
      const dd = String(defaultExp.getDate()).padStart(2, '0');
      setExpiryInput(`${yyyy}-${mm}-${dd}`);

      // Focus the name input
      setTimeout(() => {
        const nameInput = document.getElementById('food-name-input');
        if (nameInput) nameInput.focus();
      }, 100);
    }
  };

  return (
    <div className="App">
      <header className="App-header">
        <h1>🍎 Food Expiry Alert System</h1>
      </header>

      {!user ? (
        <div className="login-container">
          <form onSubmit={handleLogin} className="login-form">
            <h2>Login</h2>
            <div className="form-group">
              <label htmlFor="username">Username:</label>
              <input
                id="username"
                type="text"
                placeholder="Enter username (demo)"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="username"
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="password">Password:</label>
              <input
                id="password"
                type="password"
                placeholder="Enter password (password)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </div>
            <button type="submit" disabled={loading} className="login-btn">
              {loading ? 'Logging in...' : 'Login'}
            </button>
            <p className="demo-info">Demo: username=<strong>demo</strong>, password=<strong>password</strong></p>
          </form>
        </div>
      ) : (
        <div className="dashboard">
          <div className="welcome">
            <h2>Welcome, {user.username}!</h2>
            <button onClick={handleLogout} className="logout-btn">
              Logout
            </button>
          </div>

          <div className="scanner-section">
            <div className="scanner-card">
              <h3>📷 Scan Food Barcode</h3>
              <p>Open the scanner and point your phone camera at the barcode. If the item expires within 2 days, you'll get an alert.</p>
              <BarcodeScanner apiUrl={API_URL} token={user?.token} onResult={handleScannedItem} />
            </div>
          </div>

          {scanResult && (
            <div className={`scan-result ${scanResult.type}`}>
              {scanResult.message}
            </div>
          )}

          <div className="foods-list">
            <h3>Your Foods</h3>

            <form className="add-food" onSubmit={handleAddFood}>
              <input id="food-name-input" value={name} onChange={e=>setName(e.target.value)} placeholder="Food name" required />
              <input id="food-barcode-input" value={barcodeInput} onChange={e=>setBarcodeInput(e.target.value)} placeholder="Barcode" required />
              <input id="food-expiry-input" type="date" value={expiryInput} onChange={e=>setExpiryInput(e.target.value)} required />
              <button type="submit">Add Food</button>
            </form>

            {foods.length === 0 ? (
              <p>No food items yet.</p>
            ) : (
              <ul className="food-grid">
                {foods.map((food) => (
                  <li key={food.id} className={food.daysUntil <= 0 ? 'expired' : (food.daysUntil <=3 ? 'soon' : 'fresh')}>
                    <div className="card-header">
                      <strong>{food.name}</strong>
                      <span className="days">{food.daysUntil <= 0 ? `${-food.daysUntil}d ago` : `${food.daysUntil}d`}</span>
                    </div>
                    <div className="card-body">
                      <div>Expires: {food.expiry_date}</div>
                      {food.barcode && <div className="barcode">Barcode: {food.barcode}</div>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
