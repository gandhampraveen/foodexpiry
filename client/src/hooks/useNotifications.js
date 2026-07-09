import { useCallback } from 'react';

export const useNotifications = () => {
  const requestPermission = useCallback(async () => {
    if (!('Notification' in window)) {
      console.warn('This browser does not support desktop notifications');
      return false;
    }

    if (Notification.permission === 'granted') {
      return true;
    }

    if (Notification.permission !== 'denied') {
      const permission = await Notification.requestPermission();
      return permission === 'granted';
    }

    return false;
  }, []);

  const triggerExpiryNotifications = useCallback((foods) => {
    if (!('Notification' in window) || Notification.permission !== 'granted') {
      return;
    }

    const expiringToday = [];
    const expiringTomorrow = [];
    const expiringIn2Days = [];
    const expired = [];

    foods.forEach((food) => {
      const days = food.daysRemaining;
      if (days < 0) {
        expired.push(food.productName);
      } else if (days === 0) {
        expiringToday.push(food.productName);
      } else if (days === 1) {
        expiringTomorrow.push(food.productName);
      } else if (days === 2) {
        expiringIn2Days.push(food.productName);
      }
    });

    // Send notifications if there are any alerts
    if (expired.length > 0) {
      new Notification('⚠️ Food Expired Alert', {
        body: `${expired.length} item(s) have expired: ${expired.join(', ')}`,
        icon: '/favicon.ico',
      });
    }

    if (expiringToday.length > 0) {
      new Notification('🚨 Expiring Today!', {
        body: `${expiringToday.length} item(s) expire today: ${expiringToday.join(', ')}`,
        icon: '/favicon.ico',
      });
    }

    const soon = [...expiringTomorrow, ...expiringIn2Days];
    if (soon.length > 0) {
      new Notification('🔔 Expiring Soon', {
        body: `${soon.length} item(s) expiring within 2 days: ${soon.join(', ')}`,
        icon: '/favicon.ico',
      });
    }
  }, []);

  return { requestPermission, triggerExpiryNotifications };
};
