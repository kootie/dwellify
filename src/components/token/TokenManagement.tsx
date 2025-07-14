import React, { useEffect, useState } from 'react';
import { useWeb3 } from '@/lib/web3/Web3Provider';
import { ethers } from 'ethers';
import { toast } from 'react-toastify';

interface TokenInfo {
  balance: string;
  stakedAmount: string;
  rewards: string;
}

export const TokenManagement: React.FC = () => {
  const { provider, address, isConnected } = useWeb3();
  const [tokenInfo, setTokenInfo] = useState<TokenInfo>({
    balance: '0',
    stakedAmount: '0',
    rewards: '0'
  });
  const [stakeAmount, setStakeAmount] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const fetchTokenInfo = async () => {
    if (!provider || !address) return;

    try {
      const contract = new ethers.Contract(
        process.env.NEXT_PUBLIC_TOKEN_CONTRACT_ADDRESS!,
        [
          'function balanceOf(address) view returns (uint256)',
          'function getStakingInfo(address) view returns (uint256,uint256,uint256)'
        ],
        provider
      );

      const balance = await contract.balanceOf(address);
      const [stakedAmount, , rewards] = await contract.getStakingInfo(address);

      setTokenInfo({
        balance: ethers.utils.formatEther(balance),
        stakedAmount: ethers.utils.formatEther(stakedAmount),
        rewards: ethers.utils.formatEther(rewards)
      });
    } catch (error) {
      console.error('Error fetching token info:', error);
      toast.error('Failed to fetch token information');
    }
  };

  const handleStake = async () => {
    if (!provider || !address) return;

    try {
      setIsLoading(true);
      const signer = provider.getSigner();
      const contract = new ethers.Contract(
        process.env.NEXT_PUBLIC_TOKEN_CONTRACT_ADDRESS!,
        ['function stake(uint256)'],
        signer
      );

      const amount = ethers.utils.parseEther(stakeAmount);
      const tx = await contract.stake(amount);
      await tx.wait();

      toast.success('Successfully staked tokens');
      fetchTokenInfo();
    } catch (error) {
      console.error('Error staking tokens:', error);
      toast.error('Failed to stake tokens');
    } finally {
      setIsLoading(false);
    }
  };

  const handleUnstake = async () => {
    if (!provider || !address) return;

    try {
      setIsLoading(true);
      const signer = provider.getSigner();
      const contract = new ethers.Contract(
        process.env.NEXT_PUBLIC_TOKEN_CONTRACT_ADDRESS!,
        ['function unstake()'],
        signer
      );

      const tx = await contract.unstake();
      await tx.wait();

      toast.success('Successfully unstaked tokens');
      fetchTokenInfo();
    } catch (error) {
      console.error('Error unstaking tokens:', error);
      toast.error('Failed to unstake tokens');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isConnected) {
      fetchTokenInfo();
    }
  }, [isConnected, address]);

  if (!isConnected) {
    return (
      <div className="p-4 text-center">
        <p className="text-gray-600">Please connect your wallet to manage tokens</p>
      </div>
    );
  }

  return (
    <div className="p-6 bg-white rounded-lg shadow-lg">
      <h2 className="text-2xl font-bold mb-6">Token Management</h2>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="p-4 bg-gray-50 rounded-lg">
          <h3 className="text-sm font-medium text-gray-500">Balance</h3>
          <p className="text-2xl font-bold">{tokenInfo.balance} KPT</p>
        </div>
        <div className="p-4 bg-gray-50 rounded-lg">
          <h3 className="text-sm font-medium text-gray-500">Staked</h3>
          <p className="text-2xl font-bold">{tokenInfo.stakedAmount} KPT</p>
        </div>
        <div className="p-4 bg-gray-50 rounded-lg">
          <h3 className="text-sm font-medium text-gray-500">Rewards</h3>
          <p className="text-2xl font-bold">{tokenInfo.rewards} KPT</p>
        </div>
      </div>

      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700">Stake Amount</label>
          <input
            type="number"
            value={stakeAmount}
            onChange={(e) => setStakeAmount(e.target.value)}
            className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
            placeholder="Enter amount to stake"
          />
        </div>

        <div className="flex space-x-4">
          <button
            onClick={handleStake}
            disabled={isLoading || !stakeAmount}
            className="flex-1 bg-indigo-600 text-white px-4 py-2 rounded-md hover:bg-indigo-700 disabled:opacity-50"
          >
            {isLoading ? 'Processing...' : 'Stake Tokens'}
          </button>
          <button
            onClick={handleUnstake}
            disabled={isLoading || tokenInfo.stakedAmount === '0'}
            className="flex-1 bg-gray-600 text-white px-4 py-2 rounded-md hover:bg-gray-700 disabled:opacity-50"
          >
            {isLoading ? 'Processing...' : 'Unstake Tokens'}
          </button>
        </div>
      </div>
    </div>
  );
}; 