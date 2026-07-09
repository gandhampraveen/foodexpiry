import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import AddFoodModal from './AddFoodModal';
import './Dashboard.css';

const Dashboard = () => {
  const [foodItems, setFoodItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [alertMessage, setAlertMessage] = useState('');
  const [alertType, setAlertType] = useState('success');
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    fetchFoodItems();
  }, []);

  const fetchFoodItems = async () => {
    try {
      const response = await axios.get('/api/food-items');
      setFoodItems(response.data);
      updateAlert(response.data);
      setLoading(false);
    } catch (error) {
      console.error('Error fetching food items:', error);
      if (error.response?.status === 401) {
        logout();
        navigate('/login');
      }
      setLoading(false);
    }
  };

  const updateAlert = (items) => {
    const expired = items.filter(item => item.daysUntil < 0);
    const soon = items.filter(item => item.daysUntil >= 0 && item.daysUntil <= 3);

    if (expired.length > 0) {
      setAlertMessage(`🚨 EXPIRED: ${expired.map(i => i.name).join(', ')} — discard immediately!`);
      setAlertType('critical');
    } else if (soon.length > 0) {
      setAlertMessage(`⏰ Expiring soon (≤3 days): ${soon.map(i => i.name).join(', ')} — consume or freeze.`);
      setAlertType('warning');
    } else {
      setAlertMessage('✅ All items fresh · no expiration alerts');
      setAlertType('success');
    }
  };

  const handleAddItem = async (itemData) => {
    try {
      const response = await axios.post('/api/food-items', itemData);
      setFoodItems(prev => [...prev, response.data]);
      updateAlert([...foodItems, response.data]);
      setShowModal(false);
    } catch (error) {
      alert(error.response?.data?.error || 'Error adding item');
    }
  };

  const handleDeleteItem = async (id) => {
    if (window.confirm('Are you sure you want to delete this item?')) {
      try {
        await axios.delete(`/api/food-items/${id}`);
        const updatedItems = foodItems.filter(item => item.id !== id);
        setFoodItems(updatedItems);
        updateAlert(updatedItems);
      } catch (error) {
        alert('Error deleting item');
      }
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const getBadgeClass = (daysUntil) => {
    if (daysUntil < 0) return 'critical';
    if (daysUntil <= 3) return 'warning';
    if (daysUntil <= 7) return 'warning';
    return 'good';
  };

  const getBadgeText = (daysUntil) => {
    if (daysUntil < 0) return 'expired';
    if (daysUntil <= 3) return '⚠️ soon';
    if (daysUntil <= 7) return 'use soon';
    return 'good';
  };

  if (loading) {
    return <div className="loading-spinner"></div>;
  }

  return (
    <div className="dashboard-container">
      <div className="dashboard">
        <header className="dash-header">
          <h1>
            <i className="fas fa-boxes-stacked"></i> Food Inventory
          </h1>
          <div className="user-info">
            <i className="fas fa-user-circle"></i>
            <span>{user?.username || 'User'}</span>
            <button onClick={handleLogout} className="logout-btn">
              <i className="fas fa-sign-out-alt"></i>
            </button>
          </div>
        </header>

        <div className={`alert-banner alert-${alertType}`}>
          <i className={`fas ${alertType === 'critical' ? 'fa-triangle-exclamation' : alertType === 'warning' ? 'fa-clock' : 'fa-circle-check'}`}></i>
          <span className="alert-message">{alertMessage}</span>
        </div>

        <div className="action-bar">
          <button onClick={() => setShowModal(true)} className="add-btn">
            <i className="fas fa-plus"></i> Add Food Item
          </button>
          <span className="item-count">{foodItems.length} items</span>
        </div>

        <div className="food-grid">
          {foodItems.length === 0 ? (
            <div className="empty-state">
              <i className="fas fa-barcode scan-icon"></i>
              <p>No food items. Add your first item with barcode.</p>
            </div>
          ) : (
            foodItems.map(item => (
              <div key={item.id} className="food-card">
                <div className="card-header">
                  <h3 className="item-name">{item.name}</h3>
                  <i className="fas fa-barcode barcode-icon" 
                     onClick={() => alert(`📸 Barcode scanned: ${item.barcode}`)}></i>
                </div>
                <div className="barcode-row">
                  <i className="fas fa-upc"></i> {item.barcode}
                </div>
                <div className="expiry-row">
                  <span>
                    <i className="far fa-calendar-alt"></i> 
                    {new Date(item.expiry_date).toLocaleDateString('en-GB', { 
                      day: 'numeric', 
                      month: 'short', 
                      year: 'numeric' 
                    })}
                  </span>
                  <span className={`expiry-badge ${getBadgeClass(item.daysUntil)}`}>
                    {getBadgeText(item.daysUntil)}
                  </span>
                </div>
                <div className="card-footer">
                  <span className="days-left">
                    {item.daysUntil < 0 ? '⏳ expired' : `${item.daysUntil} day${item.daysUntil !== 1 ? 's' : ''} left`}
                  </span>
                  <button onClick={() => handleDeleteItem(item.id)} className="delete-btn">
                    <i className="fas fa-trash"></i>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <AddFoodModal 
          isOpen={showModal}
          onClose={() => setShowModal(false)}
          onAdd={handleAddItem}
        />
      </div>
    </div>
  );
};

export default Dashboard;