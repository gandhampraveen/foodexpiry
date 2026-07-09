import React, { useState, useEffect, useContext, useMemo } from 'react';
import { AuthContext } from '../context/AuthContext';
import { ThemeContext } from '../context/ThemeContext';
import { useNotifications } from '../hooks/useNotifications';
import api from '../services/api';
import BarcodeScanner from '../components/BarcodeScanner';
import FoodModal from '../components/FoodModal';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from 'recharts';
import { 
  FiLogOut, FiSun, FiMoon, FiSearch, FiTrash2, 
  FiEdit, FiAlertTriangle, FiCheckCircle, FiClock, 
  FiDownload, FiPlus, FiGrid, FiList, FiRefreshCw 
} from 'react-icons/fi';

export default function DashboardPage() {
  const { user, logout } = useContext(AuthContext);
  const { darkMode, toggleDarkMode } = useContext(ThemeContext);
  const { requestPermission, triggerExpiryNotifications } = useNotifications();

  // State
  const [foods, setFoods] = useState([]);
  const [loading, setLoading] = useState(true);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [scanResult, setScanResult] = useState(null);

  // Modals state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalTitle, setModalTitle] = useState('Add Food Item');
  const [selectedFood, setSelectedFood] = useState(null);

  // Search/Filters/Sorting
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [sortBy, setSortBy] = useState('expirySoonest');

  // Load foods
  const fetchFoods = async () => {
    try {
      setLoading(true);
      const response = await api.get('/foods');
      setFoods(response.data);
      
      // Request notification permission and trigger alerts
      const granted = await requestPermission();
      if (granted) {
        triggerExpiryNotifications(response.data);
      }
    } catch (error) {
      console.error('Error fetching food list:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFoods();
  }, []);

  // Calculate statistics
  const stats = useMemo(() => {
    const total = foods.length;
    const expired = foods.filter((f) => f.daysRemaining < 0).length;
    const expiringToday = foods.filter((f) => f.daysRemaining === 0).length;
    const expiring2Days = foods.filter((f) => f.daysRemaining > 0 && f.daysRemaining <= 2).length;
    const fresh = foods.filter((f) => f.daysRemaining > 2).length;

    return { total, expired, expiringToday, expiring2Days, fresh };
  }, [foods]);

  // Chart data
  const chartData = useMemo(() => {
    return [
      { name: 'Fresh', value: stats.fresh, color: '#10B981' },
      { name: 'Expiring Soon', value: stats.expiringToday + stats.expiring2Days, color: '#F59E0B' },
      { name: 'Expired', value: stats.expired, color: '#EF4444' },
    ].filter(item => item.value > 0);
  }, [stats]);

  // Barcode scan handler
  const handleBarcodeScanned = async (barcode) => {
    setLookupLoading(true);
    setScanResult(null);
    try {
      const response = await api.get(`/foods/lookup/${barcode}`);
      const data = response.data;

      if (data.found && data.product) {
        // Product recognized, prefill modal
        setSelectedFood({
          barcode,
          productName: data.product.productName,
          brand: data.product.brand,
          category: data.product.category,
          image: data.product.image,
          expiryDate: '',
        });
        setModalTitle('Add Scanned Food');
        setIsModalOpen(true);
        setScanResult({
          message: `Recognized product: "${data.product.productName}"! Please select its expiry date.`,
          type: 'success'
        });
      } else {
        // Unknown barcode, open modal for manual fill with barcode
        setSelectedFood({
          barcode,
          productName: '',
          brand: '',
          category: '',
          image: '',
          expiryDate: '',
        });
        setModalTitle('New Product Detected (Manual Entry)');
        setIsModalOpen(true);
        setScanResult({
          message: `Unknown barcode: "${barcode}". Please enter details manually below.`,
          type: 'warning'
        });
      }
    } catch (error) {
      console.error('Lookup failed:', error);
      // Fallback: open modal anyway with the barcode
      setSelectedFood({ barcode, productName: '', brand: '', category: '', image: '', expiryDate: '' });
      setModalTitle('Manual Entry Fallback');
      setIsModalOpen(true);
    } finally {
      setLookupLoading(false);
    }
  };

  // Add or Edit save handler
  const handleModalSubmit = async (formData) => {
    try {
      if (selectedFood && selectedFood._id) {
        // Update existing item
        await api.put(`/foods/${selectedFood._id}`, formData);
      } else {
        // Create new item
        await api.post('/foods', formData);
      }
      setIsModalOpen(false);
      setSelectedFood(null);
      fetchFoods();
    } catch (error) {
      console.error('Error saving food item:', error);
      alert('Error saving item: ' + (error.response?.data?.error || error.message));
    }
  };

  // Delete handler
  const handleDeleteFood = async (id, name) => {
    if (window.confirm(`Are you sure you want to delete "${name}"?`)) {
      try {
        await api.delete(`/foods/${id}`);
        fetchFoods();
      } catch (error) {
        console.error('Delete failed:', error);
      }
    }
  };

  // Delete all expired handler
  const handleDeleteExpired = async () => {
    if (window.confirm('Are you sure you want to delete ALL expired food items? This action is irreversible.')) {
      try {
        const response = await api.delete('/foods/expired');
        alert(`Successfully deleted ${response.data.deletedCount} expired item(s).`);
        fetchFoods();
      } catch (error) {
        console.error('Bulk delete failed:', error);
      }
    }
  };

  // Trigger manual add
  const handleOpenAddManual = () => {
    setSelectedFood(null);
    setModalTitle('Add Food Item');
    setIsModalOpen(true);
  };

  // Trigger edit mode
  const handleOpenEdit = (food) => {
    setSelectedFood(food);
    setModalTitle('Edit Product');
    setIsModalOpen(true);
  };

  // Format expiry text
  const getDaysRemainingText = (days) => {
    if (days < 0) {
      const positiveDays = Math.abs(days);
      return positiveDays === 1 ? 'Expired yesterday' : `Expired ${positiveDays} days ago`;
    }
    if (days === 0) return 'Expires today';
    if (days === 1) return 'Expires tomorrow';
    return `${days} days left`;
  };

  // CSV Export utility
  const exportToCSV = () => {
    if (foods.length === 0) return alert('No food items to export');

    const headers = ['Product Name', 'Barcode', 'Brand', 'Category', 'Expiry Date', 'Days Remaining', 'Status'];
    const rows = foods.map((food) => [
      `"${food.productName.replace(/"/g, '""')}"`,
      `"${food.barcode}"`,
      `"${food.brand.replace(/"/g, '""')}"`,
      `"${food.category.replace(/"/g, '""')}"`,
      new Date(food.expiryDate).toLocaleDateString(),
      food.daysRemaining,
      food.status
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' 
      + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `food_expiry_report_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Processed lists (search, filter, sort)
  const filteredAndSortedFoods = useMemo(() => {
    let result = [...foods];

    // Search filter
    if (search.trim()) {
      const keyword = search.toLowerCase();
      result = result.filter(
        (f) =>
          f.productName.toLowerCase().includes(keyword) ||
          f.barcode.toLowerCase().includes(keyword) ||
          f.brand.toLowerCase().includes(keyword)
      );
    }

    // Status filter
    if (statusFilter !== 'All') {
      result = result.filter((f) => f.status === statusFilter);
    }

    // Sorting
    result.sort((a, b) => {
      if (sortBy === 'expirySoonest') {
        return a.daysRemaining - b.daysRemaining;
      }
      if (sortBy === 'expiryFurthest') {
        return b.daysRemaining - a.daysRemaining;
      }
      if (sortBy === 'nameAZ') {
        return a.productName.localeCompare(b.productName);
      }
      if (sortBy === 'scanDate') {
        return new Date(b.scanDate) - new Date(a.scanDate);
      }
      return 0;
    });

    return result;
  }, [foods, search, statusFilter, sortBy]);

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 transition-colors duration-200">
      
      {/* Navigation Header */}
      <header className="sticky top-0 z-40 bg-white dark:bg-slate-900 shadow-md border-b border-slate-200/50 dark:border-slate-800/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-3xl">🍎</span>
            <h1 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Food Expiry Tracker
            </h1>
          </div>

          <div className="flex items-center gap-4">
            <span className="hidden sm:inline text-sm font-semibold text-slate-600 dark:text-slate-300">
              Welcome, {user?.username}
            </span>

            {/* Dark Mode toggle */}
            <button
              onClick={toggleDarkMode}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 transition-colors"
              aria-label="Toggle Theme"
            >
              {darkMode ? <FiSun className="h-5 w-5" /> : <FiMoon className="h-5 w-5" />}
            </button>

            {/* Logout button */}
            <button
              onClick={logout}
              className="flex items-center gap-1.5 px-3.5 py-2 text-sm font-bold bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/30 dark:hover:bg-rose-900/30 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/50 rounded-xl transition-colors"
            >
              <FiLogOut className="h-4 w-4" /> Logout
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        
        {/* KPI Panel */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          
          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl shadow-sm border border-slate-200/50 dark:border-slate-800/50 flex flex-col justify-between">
            <div className="flex items-center justify-between text-indigo-500 mb-2">
              <span className="text-sm font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Total Foods</span>
              <FiGrid className="h-6 w-6" />
            </div>
            <span className="text-3xl font-extrabold text-slate-900 dark:text-white mt-1">
              {stats.total}
            </span>
          </div>

          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl shadow-sm border border-slate-200/50 dark:border-slate-800/50 flex flex-col justify-between">
            <div className="flex items-center justify-between text-rose-500 mb-2">
              <span className="text-sm font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Expired</span>
              <FiAlertTriangle className="h-6 w-6" />
            </div>
            <span className="text-3xl font-extrabold text-rose-600 dark:text-rose-500 mt-1">
              {stats.expired}
            </span>
          </div>

          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl shadow-sm border border-slate-200/50 dark:border-slate-800/50 flex flex-col justify-between">
            <div className="flex items-center justify-between text-amber-500 mb-2">
              <span className="text-sm font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Expiring Today</span>
              <FiClock className="h-6 w-6" />
            </div>
            <span className="text-3xl font-extrabold text-amber-600 dark:text-amber-500 mt-1">
              {stats.expiringToday}
            </span>
          </div>

          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl shadow-sm border border-slate-200/50 dark:border-slate-800/50 flex flex-col justify-between">
            <div className="flex items-center justify-between text-emerald-500 mb-2">
              <span className="text-sm font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Fresh Items</span>
              <FiCheckCircle className="h-6 w-6" />
            </div>
            <span className="text-3xl font-extrabold text-emerald-600 dark:text-emerald-500 mt-1">
              {stats.fresh}
            </span>
          </div>

        </section>

        {/* Scanner and Visuals Section */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Scanner card */}
          <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-md border border-slate-200/50 dark:border-slate-800/50 relative overflow-hidden">
            {lookupLoading && (
              <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm z-30 flex items-center justify-center">
                <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl shadow-lg border border-slate-200 dark:border-slate-700 flex flex-col items-center gap-3">
                  <FiRefreshCw className="animate-spin text-indigo-600 dark:text-indigo-400 h-8 w-8" />
                  <span className="text-sm font-bold text-slate-800 dark:text-slate-200">Recognizing Product...</span>
                </div>
              </div>
            )}

            <h3 className="text-lg font-bold text-slate-950 dark:text-white mb-2">⚡ Quick Scan Addition</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">
              Scan barcode below. Recognized items auto-load brand names, categories, and pictures.
            </p>

            <BarcodeScanner onScanComplete={handleBarcodeScanned} />

            {scanResult && (
              <div className={`mt-4 p-3.5 rounded-xl border text-xs font-semibold ${
                scanResult.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/20 dark:border-emerald-900/50 dark:text-emerald-400'
                  : 'bg-amber-50 border-amber-200 text-amber-700 dark:bg-amber-950/20 dark:border-amber-900/50 dark:text-amber-400'
              }`}>
                {scanResult.message}
              </div>
            )}
          </div>

          {/* Expiry Distribution Pie Chart */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-md border border-slate-200/50 dark:border-slate-800/50 flex flex-col">
            <h3 className="text-lg font-bold text-slate-950 dark:text-white mb-2">📊 Status Breakdown</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-6">
              Distribution of fresh, soon-to-expire, and expired foods
            </p>

            <div className="flex-1 min-h-[220px]">
              {chartData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-slate-400 dark:text-slate-600 text-sm font-semibold">
                  No foods registered yet.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={chartData}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={80}
                      paddingAngle={5}
                      dataKey="value"
                    >
                      {chartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip 
                      contentStyle={{ 
                        borderRadius: '12px', 
                        borderColor: '#E2E8F0', 
                        backgroundColor: '#FFF',
                        color: '#000'
                      }} 
                    />
                    <Legend verticalAlign="bottom" height={36} iconType="circle" />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

        </section>

        {/* Food Table Section */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-md border border-slate-200/50 dark:border-slate-800/50">
          
          {/* Table Headers Actions */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 pb-6 border-b border-slate-200/60 dark:border-slate-800/60">
            <div>
              <h3 className="text-lg font-extrabold text-slate-950 dark:text-white">Your Food Inventory</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Detailed listing of your registered grocery shelf items
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                onClick={handleOpenAddManual}
                className="flex items-center gap-1.5 px-4.5 py-2 text-sm font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-md hover:shadow-lg transition-all"
              >
                <FiPlus className="h-4 w-4" /> Add Food
              </button>
              
              <button
                onClick={exportToCSV}
                className="flex items-center gap-1.5 px-4 py-2 text-sm font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl transition-all border border-slate-300/40 dark:border-slate-700/40"
              >
                <FiDownload className="h-4 w-4" /> Export CSV
              </button>

              {stats.expired > 0 && (
                <button
                  onClick={handleDeleteExpired}
                  className="flex items-center gap-1.5 px-4 py-2 text-sm font-semibold bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/20 dark:hover:bg-rose-900/30 text-rose-600 dark:text-rose-400 rounded-xl border border-rose-200/30 dark:border-rose-900/30 transition-all"
                >
                  <FiTrash2 className="h-4 w-4" /> Clear All Expired
                </button>
              )}
            </div>
          </div>

          {/* Filters, Search and Sorting panel */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            
            {/* Search */}
            <div className="relative w-full max-w-sm">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                <FiSearch />
              </span>
              <input
                type="text"
                placeholder="Search by name, barcode, brand..."
                className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 text-sm rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            {/* Filter & Sort controls */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800/60 p-1 border border-slate-200/30 dark:border-slate-700/30">
                {['All', 'Fresh', 'Expiring Soon', 'Expired'].map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setStatusFilter(tab)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                      statusFilter === tab
                        ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-white shadow-sm'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300/40 dark:border-slate-700/40 rounded-xl px-3 py-2 text-slate-700 dark:text-slate-200 focus:outline-none"
              >
                <option value="expirySoonest">Expiry Date (Soonest)</option>
                <option value="expiryFurthest">Expiry Date (Furthest)</option>
                <option value="nameAZ">Product Name (A-Z)</option>
                <option value="scanDate">Scan Date (Newest)</option>
              </select>
            </div>

          </div>

          {/* Table Container */}
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 no-scrollbar">
            {loading ? (
              <div className="flex flex-col items-center justify-center p-12 text-indigo-600 dark:text-indigo-400">
                <FiRefreshCw className="animate-spin h-8 w-8 mb-3" />
                <span className="text-sm font-semibold">Loading items...</span>
              </div>
            ) : filteredAndSortedFoods.length === 0 ? (
              <div className="text-center py-16 text-slate-500 dark:text-slate-400">
                <div className="text-4xl mb-3">📦</div>
                <h4 className="font-bold text-slate-700 dark:text-slate-300">No Food Items Found</h4>
                <p className="text-xs mt-1">Try scanning a barcode or adding a food item manually!</p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-450 dark:text-slate-400 uppercase tracking-wider">
                    <th className="px-6 py-3.5">Image</th>
                    <th className="px-6 py-3.5">Product Details</th>
                    <th className="px-6 py-3.5">Barcode</th>
                    <th className="px-6 py-3.5">Category</th>
                    <th className="px-6 py-3.5">Expiry Date</th>
                    <th className="px-6 py-3.5">Days Left</th>
                    <th className="px-6 py-3.5">Status</th>
                    <th className="px-6 py-3.5 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                  {filteredAndSortedFoods.map((food) => {
                    let badgeColor = '';
                    if (food.status === 'Expired') {
                      badgeColor = 'bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-950/20 dark:border-rose-900/30 dark:text-rose-400';
                    } else if (food.status === 'Expiring Soon') {
                      badgeColor = 'bg-amber-50 border-amber-200 text-amber-700 dark:bg-amber-950/20 dark:border-amber-900/30 dark:text-amber-400';
                    } else {
                      badgeColor = 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/20 dark:border-emerald-900/30 dark:text-emerald-400';
                    }

                    return (
                      <tr 
                        key={food._id}
                        className="hover:bg-slate-50/50 dark:hover:bg-slate-800/20 transition-colors"
                      >
                        {/* Image */}
                        <td className="px-6 py-4">
                          <div className="h-10 w-10 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200/50 dark:border-slate-700/50 flex items-center justify-center shadow-inner">
                            {food.image ? (
                              <img 
                                src={food.image} 
                                alt={food.productName} 
                                className="h-full w-full object-cover" 
                                onError={(e) => { e.target.onerror = null; e.target.src = ''; }} // Remove broken image link fallback
                              />
                            ) : (
                              <span className="text-lg font-bold text-slate-400 dark:text-slate-500">
                                {food.productName.charAt(0).toUpperCase()}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Product Name & Brand */}
                        <td className="px-6 py-4">
                          <div className="font-semibold text-slate-900 dark:text-white">{food.productName}</div>
                          {food.brand && (
                            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{food.brand}</div>
                          )}
                        </td>

                        {/* Barcode */}
                        <td className="px-6 py-4 text-xs font-mono text-slate-550 dark:text-slate-400">
                          {food.barcode}
                        </td>

                        {/* Category */}
                        <td className="px-6 py-4">
                          <span className="px-2 py-1 text-xs bg-slate-100 dark:bg-slate-800 rounded-md text-slate-600 dark:text-slate-300 border border-slate-200/40 dark:border-slate-700/40">
                            {food.category || 'General'}
                          </span>
                        </td>

                        {/* Expiry Date */}
                        <td className="px-6 py-4 text-slate-700 dark:text-slate-350">
                          {new Date(food.expiryDate).toLocaleDateString(undefined, { 
                            year: 'numeric', 
                            month: 'short', 
                            day: 'numeric' 
                          })}
                        </td>

                        {/* Days Left */}
                        <td className={`px-6 py-4 font-bold ${
                          food.daysRemaining < 0 
                            ? 'text-rose-600 dark:text-rose-450' 
                            : food.daysRemaining <= 2 
                            ? 'text-amber-600 dark:text-amber-450' 
                            : 'text-slate-700 dark:text-slate-300'
                        }`}>
                          {getDaysRemainingText(food.daysRemaining)}
                        </td>

                        {/* Status Badge */}
                        <td className="px-6 py-4">
                          <span className={`inline-flex px-2.5 py-1 text-xs font-bold rounded-lg border ${badgeColor}`}>
                            {food.status}
                          </span>
                        </td>

                        {/* Actions */}
                        <td className="px-6 py-4">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              onClick={() => handleOpenEdit(food)}
                              className="p-1.5 text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/40 border border-transparent hover:border-indigo-200/50 rounded-lg transition-colors"
                              title="Edit item"
                            >
                              <FiEdit className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteFood(food._id, food.productName)}
                              className="p-1.5 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40 border border-transparent hover:border-rose-200/50 rounded-lg transition-colors"
                              title="Delete item"
                            >
                              <FiTrash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>

                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

        </section>

      </main>

      {/* Add / Edit Food Modal */}
      <FoodModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleModalSubmit}
        initialData={selectedFood}
        title={modalTitle}
      />

    </div>
  );
}
