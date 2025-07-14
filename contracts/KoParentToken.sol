// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/security/Pausable.sol";

contract KoParentToken is ERC20, Ownable, Pausable {
    // Mapping to track staked tokens
    mapping(address => uint256) public stakedTokens;
    
    // Mapping to track staking periods
    mapping(address => uint256) public stakingStartTime;
    
    // Constants
    uint256 public constant MINIMUM_STAKE_AMOUNT = 100 * 10**18; // 100 tokens
    uint256 public constant STAKING_PERIOD = 30 days;
    uint256 public constant REWARD_RATE = 5; // 5% APY
    
    event TokensStaked(address indexed user, uint256 amount);
    event TokensUnstaked(address indexed user, uint256 amount);
    event RewardsClaimed(address indexed user, uint256 amount);
    
    constructor() ERC20("KoParent Token", "KPT") {
        // Initial supply: 1,000,000 tokens
        _mint(msg.sender, 1000000 * 10**18);
    }
    
    function pause() public onlyOwner {
        _pause();
    }
    
    function unpause() public onlyOwner {
        _unpause();
    }
    
    function stake(uint256 amount) public whenNotPaused {
        require(amount >= MINIMUM_STAKE_AMOUNT, "Amount below minimum stake");
        require(balanceOf(msg.sender) >= amount, "Insufficient balance");
        
        // Transfer tokens to contract
        _transfer(msg.sender, address(this), amount);
        
        // Update staking records
        stakedTokens[msg.sender] += amount;
        stakingStartTime[msg.sender] = block.timestamp;
        
        emit TokensStaked(msg.sender, amount);
    }
    
    function unstake() public whenNotPaused {
        require(stakedTokens[msg.sender] > 0, "No tokens staked");
        require(block.timestamp >= stakingStartTime[msg.sender] + STAKING_PERIOD, "Staking period not ended");
        
        uint256 stakedAmount = stakedTokens[msg.sender];
        uint256 rewards = calculateRewards(msg.sender);
        
        // Reset staking records
        stakedTokens[msg.sender] = 0;
        stakingStartTime[msg.sender] = 0;
        
        // Transfer staked tokens and rewards
        _transfer(address(this), msg.sender, stakedAmount);
        _mint(msg.sender, rewards);
        
        emit TokensUnstaked(msg.sender, stakedAmount);
        emit RewardsClaimed(msg.sender, rewards);
    }
    
    function calculateRewards(address user) public view returns (uint256) {
        if (stakedTokens[user] == 0) return 0;
        
        uint256 stakingDuration = block.timestamp - stakingStartTime[user];
        uint256 stakedAmount = stakedTokens[user];
        
        // Calculate rewards based on APY
        return (stakedAmount * REWARD_RATE * stakingDuration) / (365 days * 100);
    }
    
    function getStakingInfo(address user) public view returns (
        uint256 stakedAmount,
        uint256 startTime,
        uint256 availableRewards
    ) {
        return (
            stakedTokens[user],
            stakingStartTime[user],
            calculateRewards(user)
        );
    }
    
    // Override transfer functions to respect pausing
    function transfer(address to, uint256 amount) public override whenNotPaused returns (bool) {
        return super.transfer(to, amount);
    }
    
    function transferFrom(address from, address to, uint256 amount) public override whenNotPaused returns (bool) {
        return super.transferFrom(from, to, amount);
    }
} 