'use client'

import React, { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { useRouter } from 'next/navigation';
import Web3Login from '@/components/Dashboard/Web3Login';
import Home from '@/components/Dashboard/Home';

interface Property {
  id: string;
  title: string;
  price: number;
  status?: string;
}

interface Stake {
  id: string;
  homeId: string;
  amount: number;
}

interface UserData {
  tokenBalance: number;
  properties: Property[];
  stakes: Stake[];
}

const DashboardPage = () => {
  const [data, setData] = useState<UserData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null); // property/stake id
  const router = useRouter();

  useEffect(() => {
    // TODO: Replace with real user ID/session
    const fetchData = async () => {
      setLoading(true);
      setError(null);
      try {
        // Fetch user data (mocked for now)
        // Replace with real API calls
        const res = await fetch('/api/dashboard');
        if (!res.ok) throw new Error('Failed to fetch dashboard data');
        const result = await res.json();
        setData(result);
      } catch (err) {
        setError('Error loading dashboard');
        toast.error('Error loading dashboard');
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  // Quick Actions
  const handleDelete = async (propertyId: string) => {
    if (!window.confirm('Are you sure you want to delete this property?')) return;
    setActionLoading(propertyId);
    try {
      // Placeholder: Call DELETE API
      await new Promise((res) => setTimeout(res, 1000));
      toast.success('Property deleted!');
      setData((prev) => prev ? { ...prev, properties: prev.properties.filter(p => p.id !== propertyId) } : prev);
    } catch {
      toast.error('Failed to delete property');
    } finally {
      setActionLoading(null);
    }
  };

  const handleUnstake = async (stakeId: string) => {
    if (!window.confirm('Are you sure you want to unstake?')) return;
    setActionLoading(stakeId);
    try {
      // Placeholder: Call UNSTAKE API
      await new Promise((res) => setTimeout(res, 1000));
      toast.success('Unstaked successfully!');
      setData((prev) => prev ? { ...prev, stakes: prev.stakes.filter(s => s.id !== stakeId) } : prev);
    } catch {
      toast.error('Failed to unstake');
    } finally {
      setActionLoading(null);
    }
  };

  if (loading) return <div className="p-8">Loading dashboard...</div>;
  if (error) return <div className="p-8 text-red-500">{error}</div>;
  if (!data) return null;

  return (
    <div className="max-w-4xl mx-auto p-8">
      <h1 className="text-2xl font-bold mb-6">Dashboard</h1>
      <div className="mb-6">
        <span className="font-semibold">Token Balance:</span> {data.tokenBalance}
      </div>
      <div className="mb-8">
        <h2 className="text-xl font-semibold mb-2">Your Properties</h2>
        {data.properties.length === 0 ? (
          <div>No properties found.</div>
        ) : (
          <ul className="space-y-2">
            {data.properties.map((property) => (
              <li key={property.id} className="border p-4 rounded flex justify-between items-center">
                <div>
                  <div className="font-bold">{property.title}</div>
                  <div className="text-gray-600">${property.price}</div>
                  {property.status && <div className="text-xs text-gray-400">{property.status}</div>}
                </div>
                <div className="flex gap-2">
                  <button
                    className="bg-blue-500 text-white px-3 py-1 rounded"
                    onClick={() => router.push(`/properties/edit/${property.id}`)}
                  >
                    Edit
                  </button>
                  <button
                    className="bg-red-500 text-white px-3 py-1 rounded"
                    onClick={() => handleDelete(property.id)}
                    disabled={actionLoading === property.id}
                  >
                    {actionLoading === property.id ? 'Deleting...' : 'Delete'}
                  </button>
                  <button
                    className="bg-green-500 text-white px-3 py-1 rounded"
                    onClick={() => router.push(`/properties/stake/${property.id}`)}
                  >
                    Stake
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <h2 className="text-xl font-semibold mb-2">Your Stakes</h2>
        {data.stakes.length === 0 ? (
          <div>No stakes found.</div>
        ) : (
          <ul className="space-y-2">
            {data.stakes.map((stake) => (
              <li key={stake.id} className="border p-4 rounded flex justify-between items-center">
                <div>
                  <div>Property ID: {stake.homeId}</div>
                  <div className="text-gray-600">Amount: {stake.amount}</div>
                </div>
                <button
                  className="bg-yellow-500 text-white px-3 py-1 rounded"
                  onClick={() => handleUnstake(stake.id)}
                  disabled={actionLoading === stake.id}
                >
                  {actionLoading === stake.id ? 'Unstaking...' : 'Unstake'}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default DashboardPage;