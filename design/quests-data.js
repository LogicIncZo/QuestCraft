/* Generated from public/quests/*.json for the static UX prototype. Do not ship. */
window.QUEST_DATA = [
  {
    "id": "aadhaar-quest",
    "accent": "#C9962E",
    "name": "Aadhaar Quest",
    "description": "Navigate the challenges and opportunities of India's digital identity system.",
    "resources": [
      {
        "name": "Money",
        "initial": 1500,
        "min": 0,
        "max": 3000,
        "color": "bg-green-500"
      },
      {
        "name": "Time",
        "initial": 200,
        "min": 0,
        "max": 400,
        "color": "bg-blue-500"
      },
      {
        "name": "Information",
        "initial": 50,
        "min": 0,
        "max": 100,
        "color": "bg-purple-500"
      }
    ],
    "locations": [
      {
        "name": "Start",
        "type": "START",
        "color": null,
        "description": "Collect resources as you pass GO."
      },
      {
        "name": "Biometric Mismatch",
        "type": "PROPERTY",
        "color": "bg-amber-700",
        "description": "Your fingerprint doesn't match the record."
      },
      {
        "name": "Chance",
        "type": "CHANCE",
        "color": null,
        "description": "Draw a chance card."
      },
      {
        "name": "Aadhaar Center",
        "type": "PROPERTY",
        "color": "bg-amber-700",
        "description": "Update your demographic data."
      },
      {
        "name": "Bureaucracy Tax",
        "type": "TAX",
        "color": null,
        "description": "Pay a fee for paperwork."
      },
      {
        "name": "Rural Kiosk",
        "type": "UTILITY",
        "color": null,
        "description": "Access services in a rural area."
      },
      {
        "name": "eAadhaar Download",
        "type": "PROPERTY",
        "color": "bg-sky-600",
        "description": "Download a digital copy of your Aadhaar card."
      },
      {
        "name": "Data Breach",
        "type": "PROPERTY",
        "color": "bg-sky-600",
        "description": "Your personal data has been compromised."
      },
      {
        "name": "Chance",
        "type": "CHANCE",
        "color": null,
        "description": "Draw a chance card."
      },
      {
        "name": "Grievance Redressal",
        "type": "PROPERTY",
        "color": "bg-sky-600",
        "description": "File a complaint about an Aadhaar-related issue."
      },
      {
        "name": "Jail / Just Visiting",
        "type": "JAIL",
        "color": null,
        "description": "Your account is frozen due to a security alert."
      },
      {
        "name": "Welfare Exclusion",
        "type": "PROPERTY",
        "color": "bg-rose-600",
        "description": "Denied benefits due to an authentication failure."
      },
      {
        "name": "DBT Success",
        "type": "UTILITY",
        "color": null,
        "description": "Receive a government subsidy directly in your bank account."
      },
      {
        "name": "Deactivation Error",
        "type": "PROPERTY",
        "color": "bg-rose-600",
        "description": "Your Aadhaar number is mistakenly deactivated."
      },
      {
        "name": "Chance",
        "type": "CHANCE",
        "color": null,
        "description": "Draw a chance card."
      },
      {
        "name": "Community Chest",
        "type": "COMMUNITY_CHEST",
        "color": null,
        "description": "Draw a community chest card."
      },
      {
        "name": "Server Downtime",
        "type": "PROPERTY",
        "color": "bg-emerald-600",
        "description": "Aadhaar authentication services are temporarily unavailable."
      },
      {
        "name": "Identity Theft",
        "type": "PROPERTY",
        "color": "bg-emerald-600",
        "description": "A fraudster has used your Aadhaar details for a loan."
      },
      {
        "name": "Service Denial Tax",
        "type": "TAX",
        "color": null,
        "description": "Pay extra for a service because you can't authenticate."
      },
      {
        "name": "Community Chest",
        "type": "COMMUNITY_CHEST",
        "color": null,
        "description": "Draw a community chest card."
      },
      {
        "name": "Free Parking",
        "type": "FREE_PARKING",
        "color": null,
        "description": "A moment of peace. No events happen here."
      },
      {
        "name": "KYC Update",
        "type": "PROPERTY",
        "color": "bg-indigo-500",
        "description": "Update your Know Your Customer details with a financial institution."
      },
      {
        "name": "Chance",
        "type": "CHANCE",
        "color": null,
        "description": "Draw a chance card."
      },
      {
        "name": "Mobile Number Link",
        "type": "PROPERTY",
        "color": "bg-indigo-500",
        "description": "Link your mobile number to your Aadhaar."
      },
      {
        "name": "Privacy Concern",
        "type": "PROPERTY",
        "color": "bg-indigo-500",
        "description": "News breaks about potential misuse of Aadhaar data."
      },
      {
        "name": "Digital Payments",
        "type": "UTILITY",
        "color": null,
        "description": "Use Aadhaar Enabled Payment System (AEPS)."
      },
      {
        "name": "Court Ruling",
        "type": "PROPERTY",
        "color": "bg-slate-500",
        "description": "The Supreme Court passes a new ruling on Aadhaar's scope."
      },
      {
        "name": "SIM Card Verification",
        "type": "PROPERTY",
        "color": "bg-slate-500",
        "description": "Get a new SIM card using your Aadhaar eKYC."
      },
      {
        "name": "Community Chest",
        "type": "COMMUNITY_CHEST",
        "color": null,
        "description": "Draw a community chest card."
      },
      {
        "name": "Virtual ID Creation",
        "type": "PROPERTY",
        "color": "bg-slate-500",
        "description": "Create a temporary, revocable 16-digit virtual ID to mask your Aadhaar number."
      },
      {
        "name": "Data Seeding Error",
        "type": "PROPERTY",
        "color": "bg-slate-500",
        "description": "Your Aadhaar is incorrectly linked to someone else's bank account."
      },
      {
        "name": "Go To Jail",
        "type": "GO_TO_JAIL",
        "color": null,
        "description": "A major authentication failure has locked your bank account. Go to Jail."
      }
    ],
    "jailPosition": 10,
    "scenarios": {
      "Biometric Mismatch": [
        {
          "id": "bio-mismatch-1",
          "title": "Pension Blocked by Fingerprint",
          "description": "An elderly relative's pension is blocked because their worn-out fingerprints can't be authenticated by the biometric scanner at the bank.",
          "choices": [
            {
              "text": "Travel to find a branch with an iris scanner.",
              "outcome": {
                "explanation": "The iris scan works! However, finding a device and getting it done took a lot of travel and time, but the pension is secured.",
                "resourceChanges": [
                  {
                    "name": "money",
                    "value": -100
                  },
                  {
                    "name": "time",
                    "value": -50
                  },
                  {
                    "name": "information",
                    "value": 5
                  }
                ]
              }
            },
            {
              "text": "Go through the manual override process with the bank manager.",
              "outcome": {
                "explanation": "The bank manager is reluctant and the manual process involves a mountain of paperwork and multiple visits, costing you immense time.",
                "resourceChanges": [
                  {
                    "name": "money",
                    "value": -20
                  },
                  {
                    "name": "time",
                    "value": -80
                  }
                ]
              }
            }
          ]
        }
      ]
    },
    "chanceCards": [
      {
        "description": "Your bank requires an urgent e-KYC update. Lose Time.",
        "resourceChanges": [
          {
            "name": "time",
            "value": -15
          }
        ],
        "moveTo": null
      },
      {
        "description": "You receive a small tax refund via direct deposit. Gain Money.",
        "resourceChanges": [
          {
            "name": "money",
            "value": 100
          }
        ],
        "moveTo": null
      },
      {
        "description": "A helpful official guides you through a complex process. Gain Time.",
        "resourceChanges": [
          {
            "name": "time",
            "value": 20
          }
        ],
        "moveTo": null
      },
      {
        "description": "You spot a phishing attempt and report it. Gain Information.",
        "resourceChanges": [
          {
            "name": "information",
            "value": 10
          }
        ],
        "moveTo": null
      }
    ],
    "communityChestCards": [
      {
        "description": "A community workshop on digital literacy helps you secure your accounts. Gain Information.",
        "resourceChanges": [
          {
            "name": "information",
            "value": 20
          }
        ],
        "moveTo": null
      },
      {
        "description": "Your neighborhood experiences a prolonged server outage. Lose Time.",
        "resourceChanges": [
          {
            "name": "time",
            "value": -25
          }
        ],
        "moveTo": null
      },
      {
        "description": "You help an elderly neighbor link their Aadhaar to their pension account. Gain good will.",
        "resourceChanges": [],
        "moveTo": null
      }
    ],
    "footerSections": [
      {
        "title": "Rules",
        "content": "The goal is to be the last player with positive resources. If any of your resources (Money, Time, Information) drop to 0 or below, you are bankrupt and out of the game. Roll the dice, move your token, and follow the instructions on the space you land on. Good luck!"
      },
      {
        "title": "About Aadhaar Quest",
        "content": "This game is an educational tool designed to explore the complexities and trade-offs of a national digital identity system like India's Aadhaar. It is a work of fiction, but inspired by real-world events and challenges. It is not affiliated with any government body."
      }
    ]
  },
  {
    "id": "architects-of-ai-quest",
    "accent": "#4C7C89",
    "name": "Architects of AI",
    "description": "Balance your Budget, Accuracy, and Efficiency as you navigate the complex world of AI architecture and development.",
    "resources": [
      {
        "name": "Budget",
        "initial": 1500,
        "min": 0,
        "max": 3000,
        "color": "bg-green-500"
      },
      {
        "name": "Accuracy",
        "initial": 80,
        "min": 0,
        "max": 160,
        "color": "bg-blue-500"
      },
      {
        "name": "Efficiency",
        "initial": 100,
        "min": 0,
        "max": 200,
        "color": "bg-yellow-500"
      }
    ],
    "locations": [
      {
        "name": "Project Kick-off",
        "type": "START",
        "color": null,
        "description": "Begin your journey as an AI Architect, securing initial funding and resources."
      },
      {
        "name": "Data Acquisition",
        "type": "PROPERTY",
        "color": "bg-purple-600",
        "description": "Invest in gathering high-quality data crucial for robust AI models."
      },
      {
        "name": "Team Collaboration",
        "type": "COMMUNITY_CHEST",
        "color": null,
        "description": "A collaborative effort or community event affects your project."
      },
      {
        "name": "Feature Engineering",
        "type": "PROPERTY",
        "color": "bg-purple-600",
        "description": "Develop and refine features to improve your model's performance."
      },
      {
        "name": "Regulatory Audit",
        "type": "TAX",
        "color": null,
        "description": "Pay for compliance checks and ethical reviews."
      },
      {
        "name": "Cloud Computing Credits",
        "type": "UTILITY",
        "color": null,
        "description": "Acquire computing power for your intensive AI tasks."
      },
      {
        "name": "Debugging Chamber",
        "type": "JAIL",
        "color": null,
        "description": "Caught in a critical system bug or development standstill. Lose a turn."
      },
      {
        "name": "Model Training Farm",
        "type": "PROPERTY",
        "color": "bg-blue-600",
        "description": "Set up the environment for training your AI models."
      },
      {
        "name": "Unexpected Bug",
        "type": "CHANCE",
        "color": null,
        "description": "An unexpected event or opportunity arises in your development cycle."
      },
      {
        "name": "Validation Lab",
        "type": "PROPERTY",
        "color": "bg-blue-600",
        "description": "Rigorously test your AI models to ensure accuracy and prevent overfiting."
      },
      {
        "name": "Automated Deployment",
        "type": "PROPERTY",
        "color": "bg-blue-600",
        "description": "Automate the process of deploying your AI solutions."
      },
      {
        "name": "Innovation Hub",
        "type": "FREE_PARKING",
        "color": null,
        "description": "A space for innovation and breakthroughs, free from immediate costs or setbacks."
      },
      {
        "name": "Edge AI Processor",
        "type": "PROPERTY",
        "color": "bg-pink-600",
        "description": "Integrate AI directly into devices and local systems for faster processing."
      },
      {
        "name": "User Feedback Loop",
        "type": "COMMUNITY_CHEST",
        "color": null,
        "description": "Community input or open-source contribution affects your project."
      },
      {
        "name": "Robotics Integration",
        "type": "PROPERTY",
        "color": "bg-pink-600",
        "description": "Develop AI that controls or enhances robotic systems."
      },
      {
        "name": "Energy Grid",
        "type": "UTILITY",
        "color": null,
        "description": "Power your AI operations and infrastructure."
      },
      {
        "name": "Quantum Computing Lab",
        "type": "PROPERTY",
        "color": "bg-pink-600",
        "description": "Explore cutting-edge computational methods for complex AI problems."
      },
      {
        "name": "Intellectual Property Fee",
        "type": "TAX",
        "color": null,
        "description": "Pay fees related to patenting or licensing your AI developments."
      },
      {
        "name": "System Crash",
        "type": "GO_TO_JAIL",
        "color": null,
        "description": "A critical system failure leads to significant delays and debugging."
      },
      {
        "name": "Natural Language Processing",
        "type": "PROPERTY",
        "color": "bg-orange-600",
        "description": "Develop AI that understands, interprets, and generates human language."
      },
      {
        "name": "Market Shift",
        "type": "CHANCE",
        "color": null,
        "description": "An unexpected event or opportunity arises in your development cycle."
      },
      {
        "name": "Computer Vision Module",
        "type": "PROPERTY",
        "color": "bg-orange-600",
        "description": "Create AI capable of interpreting and understanding visual information."
      },
      {
        "name": "Ethical AI Review",
        "type": "COMMUNITY_CHEST",
        "color": null,
        "description": "Community input or open-source contribution affects your project."
      },
      {
        "name": "Reinforcement Learning Arena",
        "type": "PROPERTY",
        "color": "bg-orange-600",
        "description": "Design AI that learns through trial and error in interactive environments."
      }
    ],
    "jailPosition": 6,
    "scenarios": {
      "Data Acquisition": [
        {
          "id": "data-acquisition-0",
          "title": "The Premium Dataset Dilemma",
          "description": "Your data acquisition team has discovered a highly curated, premium dataset from an external vendor. It promises exceptional relevance and quality for your next AI model, but its licensing fee is substantial. Acquiring it would drain a significant portion of your remaining budget for this phase.",
          "choices": [
            {
              "text": "Acquire the premium dataset, despite the cost.",
              "outcome": {
                "explanation": "Investing in the premium dataset provided a significant boost to model performance, leveraging its high relevance and quality. However, the licensing fees put a notable dent in your budget, and integration required unforeseen effort.",
                "resourceChanges": [
                  {
                    "name": "budget",
                    "value": -150
                  },
                  {
                    "name": "accuracy",
                    "value": 100
                  },
                  {
                    "name": "efficiency",
                    "value": -20
                  }
                ]
              }
            },
            {
              "text": "Decline the premium dataset and rely on existing sources.",
              "outcome": {
                "explanation": "You saved significant budget by avoiding the premium dataset. While your current models remain stable, you've missed out on a potential leap in quality, and future accuracy improvements might be harder to achieve with existing data.",
                "resourceChanges": [
                  {
                    "name": "budget",
                    "value": 20
                  },
                  {
                    "name": "accuracy",
                    "value": -30
                  },
                  {
                    "name": "efficiency",
                    "value": 10
                  }
                ]
              }
            }
          ]
        }
      ]
    },
    "chanceCards": [
      {
        "description": "Crucial breakthrough! Your research yields unexpected positive results.",
        "resourceChanges": [
          {
            "name": "budget",
            "value": 200
          },
          {
            "name": "accuracy",
            "value": 10
          }
        ],
        "moveTo": null
      },
      {
        "description": "Urgent client request! You need to accelerate development.",
        "resourceChanges": [
          {
            "name": "budget",
            "value": -100
          },
          {
            "name": "efficiency",
            "value": 15
          }
        ],
        "moveTo": null
      },
      {
        "description": "Critical data corruption. Requires extensive re-validation.",
        "resourceChanges": [
          {
            "name": "accuracy",
            "value": -10
          },
          {
            "name": "efficiency",
            "value": -20
          }
        ],
        "moveTo": null
      },
      {
        "description": "Open-source contribution improves a core library. Saves time and money.",
        "resourceChanges": [
          {
            "name": "budget",
            "value": 75
          },
          {
            "name": "efficiency",
            "value": 10
          }
        ],
        "moveTo": null
      },
      {
        "description": "Unexpected hardware failure. Replacing components costs time and money.",
        "resourceChanges": [
          {
            "name": "budget",
            "value": -150
          },
          {
            "name": "efficiency",
            "value": -25
          }
        ],
        "moveTo": null
      },
      {
        "description": "New industry standard emerges. Your current model is slightly outdated.",
        "resourceChanges": [
          {
            "name": "accuracy",
            "value": -5
          },
          {
            "name": "efficiency",
            "value": -10
          }
        ],
        "moveTo": null
      }
    ],
    "communityChestCards": [
      {
        "description": "Receive an grant for open-source contributions. Boosts your project.",
        "resourceChanges": [
          {
            "name": "budget",
            "value": 150
          },
          {
            "name": "efficiency",
            "value": 5
          }
        ],
        "moveTo": null
      },
      {
        "description": "Attend an industry conference. Gain insights but incur costs.",
        "resourceChanges": [
          {
            "name": "budget",
            "value": -50
          },
          {
            "name": "accuracy",
            "value": 5
          }
        ],
        "moveTo": null
      },
      {
        "description": "Your team identifies a critical bug early. Saves future rework.",
        "resourceChanges": [
          {
            "name": "accuracy",
            "value": 10
          },
          {
            "name": "efficiency",
            "value": 10
          }
        ],
        "moveTo": null
      },
      {
        "description": "Public opinion shifts against your AI's application. Requires a pivot.",
        "resourceChanges": [
          {
            "name": "accuracy",
            "value": -15
          },
          {
            "name": "budget",
            "value": -75
          }
        ],
        "moveTo": null
      },
      {
        "description": "A successful marketing campaign boosts your project's visibility.",
        "resourceChanges": [
          {
            "name": "budget",
            "value": 100
          }
        ],
        "moveTo": null
      },
      {
        "description": "Mandatory team-building exercise. Costs time but improves morale.",
        "resourceChanges": [
          {
            "name": "efficiency",
            "value": -5
          },
          {
            "name": "budget",
            "value": -25
          }
        ],
        "moveTo": null
      }
    ],
    "footerSections": [
      {
        "title": "Rules",
        "content": "<h3>Objective:</h3><p>Be the last AI Architect standing, or the one with the highest total resource value when a set number of turns or a game-ending condition is met. Accumulate AI projects (properties) to generate revenue and improve your capabilities.</p><h3>Gameplay:</h3><ul><li>Players roll a die and move around the board.</li><li>Landing on a <strong>PROPERTY</strong> allows you to purchase it. Once owned, other players landing on it pay you 'Budget' for its usage.</li><li><strong>CHANCE</strong> and <strong>COMMUNITY CHEST</strong> cards present unexpected events that modify your resources.</li><li><strong>TAX</strong> spaces require immediate 'Budget' payment.</li><li><strong>UTILITY</strong> spaces represent essential services; their cost might depend on other factors.</li><li><strong>GO TO JAIL</strong> sends you to the 'Debugging Chamber' where you lose turns or pay to be released.</li><li><strong>FREE PARKING</strong> is a safe space with no immediate effect.</li><li>Passing 'Project Kick-off' grants you a bonus in Budget and Efficiency.</li></ul><h3>Resources:</h3><ul><li><strong>Budget:</strong> Represents your financial capital. Running out means bankruptcy.</li><li><strong>Accuracy:</strong> Reflects the precision and quality of your AI models. Low accuracy can lead to project failures.</li><li><strong>Efficiency:</strong> Measures the speed and streamlined nature of your development process. High efficiency means faster project completion.</li></ul><h3>Winning:</h3><p>The game ends after a predetermined number of rounds or when all but one player has gone bankrupt. The winner is the player with the highest combined value of Budget, Accuracy, and Efficiency, plus the value of their owned properties.</p>"
      },
      {
        "title": "About",
        "content": "Welcome to 'Architects of AI'! In this game, you step into the shoes of an AI Architect, tasked with developing groundbreaking artificial intelligence solutions. But it's not just about innovation; it's about navigating the delicate balance between project constraints. Every decision you make impacts your Budget, the Accuracy of your models, and the Efficiency of your development process. Learn to strategize, adapt to unexpected challenges, and master resource management as you build your AI empire. Can you optimize your way to success and become the ultimate AI Architect?"
      }
    ]
  },
  {
    "id": "chennai_-city-of-mayors-quest",
    "accent": "#A85442",
    "name": "Chennai: City of Mayors",
    "description": "Embody the Mayor of Chennai, balancing critical resources to transform the city into a beacon of progress and livability.",
    "resources": [
      {
        "name": "Public Trust",
        "initial": 100,
        "min": 0,
        "max": 200,
        "color": "bg-blue-500"
      },
      {
        "name": "City Funds",
        "initial": 2000,
        "min": 0,
        "max": 4000,
        "color": "bg-green-500"
      },
      {
        "name": "Urban Resilience",
        "initial": 50,
        "min": 0,
        "max": 100,
        "color": "bg-orange-500"
      }
    ],
    "locations": [
      {
        "name": "Chennai Central Station",
        "type": "START",
        "color": null,
        "description": "The bustling heart of the city, where your mayoral journey begins. Pass here to collect your annual budget."
      },
      {
        "name": "Mylapore Heritage Zone",
        "type": "PROPERTY",
        "color": "bg-red-600",
        "description": "A historic cultural hub, rich with ancient temples and traditional houses. Balancing preservation with modernization is key to keeping public trust."
      },
      {
        "name": "Mayor's Discretion",
        "type": "CHANCE",
        "color": null,
        "description": "Land here to face an unexpected event requiring your swift decision-making, with outcomes that can shift resources dramatically."
      },
      {
        "name": "T. Nagar Commercial Hub",
        "type": "PROPERTY",
        "color": "bg-red-600",
        "description": "Chennai's busiest shopping district, a source of immense commercial opportunity but also notorious for traffic congestion and waste management challenges."
      },
      {
        "name": "Police Headquarters",
        "type": "JAIL",
        "color": null,
        "description": "Caught for a lapse in oversight or public duty? Head to the Police Headquarters to reflect on your policies and the implications of your decisions."
      },
      {
        "name": "Besant Nagar Beachfront",
        "type": "PROPERTY",
        "color": "bg-yellow-600",
        "description": "A vibrant public space and popular recreation spot along the coast. Its upkeep and cleanliness directly reflect on public sentiment and city livability."
      },
      {
        "name": "Public Service Initiative",
        "type": "COMMUNITY_CHEST",
        "color": null,
        "description": "A chance to positively impact the community or benefit from collective efforts, potentially boosting public trust or urban resilience."
      },
      {
        "name": "Koyambedu Wholesale Market",
        "type": "PROPERTY",
        "color": "bg-yellow-600",
        "description": "The nerve center for fresh produce and goods, vital for the city's supply chain and economy, but also prone to congestion and logistical nightmares."
      },
      {
        "name": "Property Tax Assessment",
        "type": "TAX",
        "color": null,
        "description": "Time to collect property taxes to fund essential city services. Citizens expect efficiency and fairness in how their contributions are managed."
      },
      {
        "name": "Guindy National Park",
        "type": "FREE_PARKING",
        "color": null,
        "description": "A tranquil urban oasis. Take a break from mayoral duties and enjoy the city's green lung. No immediate gains or losses here."
      },
      {
        "name": "Perungudi Waste Management Site",
        "type": "PROPERTY",
        "color": "bg-green-600",
        "description": "A critical facility for processing the city's vast amounts of waste. Modernization of this site significantly improves urban health and environmental quality."
      },
      {
        "name": "Mayor's Discretion",
        "type": "CHANCE",
        "color": null,
        "description": "An unforeseen circumstance demands your attention and strategic response. Be prepared for either a windfall or a setback that affects your resources."
      },
      {
        "name": "Water Desalination Plant",
        "type": "PROPERTY",
        "color": "bg-green-600",
        "description": "Essential for Chennai's water security, especially during droughts. Investment here boosts urban resilience and secures the city's future."
      },
      {
        "name": "MTC Bus Depot",
        "type": "UTILITY",
        "color": null,
        "description": "The backbone of Chennai's public transportation. Upgrading the fleet and expanding routes improves citizen mobility, reduces congestion, and enhances air quality."
      },
      {
        "name": "Public Works Audit",
        "type": "GO_TO_JAIL",
        "color": null,
        "description": "Your department is under intense scrutiny. A major audit has revealed irregularities. Go directly to Police Headquarters! Do not pass GO, do not collect budget."
      },
      {
        "name": "Chennai Metro Rail Expansion",
        "type": "PROPERTY",
        "color": "bg-blue-600",
        "description": "Expanding the city's modern rapid transit system. This project is high cost, but offers immense long-term benefits for connectivity and environmental sustainability."
      },
      {
        "name": "Public Service Initiative",
        "type": "COMMUNITY_CHEST",
        "color": null,
        "description": "An opportunity to demonstrate civic responsibility and gain public support, possibly through a local initiative or community event."
      },
      {
        "name": "TIDEL Park IT Corridor",
        "type": "PROPERTY",
        "color": "bg-blue-600",
        "description": "The heart of Chennai's booming IT sector, attracting global investment and creating high-value jobs. A key to the city's economic future."
      },
      {
        "name": "Infrastructure Development Fund",
        "type": "TAX",
        "color": null,
        "description": "Contribute to the city's long-term growth and resilience by investing in crucial infrastructure projects. This ensures the city can withstand future challenges."
      },
      {
        "name": "Chennai Corporation Building",
        "type": "PROPERTY",
        "color": "bg-purple-600",
        "description": "The seat of municipal power. Owning this signifies your absolute control over city administration and the ability to enact major policy changes."
      }
    ],
    "jailPosition": 4,
    "scenarios": {
      "Mylapore Heritage Zone": [
        {
          "id": "mylapore-heritage-zone-0",
          "title": "The Fading Echoes of Agraharams",
          "description": "You stand before a cluster of aging Agraharam houses in Mylapore, properties owned by the venerable Kapaleeshwarar Temple Trust. These traditional homes, with their unique architectural style, are showing significant signs of wear and tear. A proposal has been put forth: demolish these structures and build modern, multi-storey apartments that could house more families and generate substantial revenue for city development. However, heritage conservationists and many long-time residents are passionately advocating for their preservation, fearing the irreversible loss of Mylapore's cultural soul.",
          "choices": [
            {
              "text": "Champion Modern Redevelopment.",
              "outcome": {
                "explanation": "The old structures are replaced with new, efficient buildings, addressing housing needs and bringing in more funds. However, a significant part of Mylapore's unique architectural heritage is lost, and some residents feel disconnected from their past.",
                "resourceChanges": [
                  {
                    "name": "city funds",
                    "value": 30
                  },
                  {
                    "name": "public trust",
                    "value": -20
                  },
                  {
                    "name": "urban resilience",
                    "value": 10
                  }
                ]
              }
            },
            {
              "text": "Invest in Heritage Restoration.",
              "outcome": {
                "explanation": "The historic Agraharam houses are beautifully restored, preserving Mylapore's unique charm and cultural identity. While this requires a significant investment and may not maximize housing capacity, it strengthens community bonds and attracts heritage tourism.",
                "resourceChanges": [
                  {
                    "name": "city funds",
                    "value": -25
                  },
                  {
                    "name": "public trust",
                    "value": 30
                  },
                  {
                    "name": "urban resilience",
                    "value": 5
                  }
                ]
              }
            }
          ]
        }
      ]
    },
    "chanceCards": [
      {
        "description": "You successfully implemented early warning systems and flood mitigation projects. Chennai is better prepared for the monsoon deluge!",
        "resourceChanges": [
          {
            "name": "urban resilience",
            "value": 10
          },
          {
            "name": "public trust",
            "value": 15
          },
          {
            "name": "city funds",
            "value": -200
          }
        ],
        "moveTo": null
      },
      {
        "description": "An aging flyover in a major artery collapsed due to lack of maintenance. Urgent repairs are needed, causing traffic nightmares.",
        "resourceChanges": [
          {
            "name": "urban resilience",
            "value": -15
          },
          {
            "name": "public trust",
            "value": -10
          },
          {
            "name": "city funds",
            "value": -400
          }
        ],
        "moveTo": null
      },
      {
        "description": "Chennai hosted a major Global Investor Summit, attracting significant foreign direct investment and boosting the city's economic outlook.",
        "resourceChanges": [
          {
            "name": "city funds",
            "value": 500
          },
          {
            "name": "public trust",
            "value": 20
          }
        ],
        "moveTo": null
      },
      {
        "description": "A sudden power grid failure plunges large parts of the city into darkness, causing widespread disruption and frustration.",
        "resourceChanges": [
          {
            "name": "urban resilience",
            "value": -10
          },
          {
            "name": "public trust",
            "value": -15
          },
          {
            "name": "city funds",
            "value": -100
          }
        ],
        "moveTo": null
      },
      {
        "description": "Your administration secured a prestigious national grant for the restoration and preservation of a historical landmark, enhancing cultural pride.",
        "resourceChanges": [
          {
            "name": "city funds",
            "value": 150
          },
          {
            "name": "public trust",
            "value": 10
          }
        ],
        "moveTo": null
      },
      {
        "description": "Fisherfolk protest new port development impacting traditional livelihoods. Requires careful negotiation and potential compensation.",
        "resourceChanges": [
          {
            "name": "public trust",
            "value": -20
          },
          {
            "name": "city funds",
            "value": -50
          }
        ],
        "moveTo": null
      },
      {
        "description": "A severe dengue outbreak challenges public health systems. Urgent public awareness campaigns and mosquito control measures are initiated.",
        "resourceChanges": [
          {
            "name": "urban resilience",
            "value": -10
          },
          {
            "name": "public trust",
            "value": -10
          },
          {
            "name": "city funds",
            "value": -250
          }
        ],
        "moveTo": null
      },
      {
        "description": "Your innovative waste-to-energy project successfully launches, generating revenue for the city and significantly reducing landfill burden.",
        "resourceChanges": [
          {
            "name": "urban resilience",
            "value": 15
          },
          {
            "name": "city funds",
            "value": 100
          },
          {
            "name": "public trust",
            "value": 10
          }
        ],
        "moveTo": null
      }
    ],
    "communityChestCards": [
      {
        "description": "Thousands of citizens participated in a city-wide cleanup drive, boosting morale and the city's appearance.",
        "resourceChanges": [
          {
            "name": "public trust",
            "value": 25
          },
          {
            "name": "urban resilience",
            "value": 5
          }
        ],
        "moveTo": null
      },
      {
        "description": "You invested in new public libraries and learning centers, enhancing educational opportunities for citizens.",
        "resourceChanges": [
          {
            "name": "public trust",
            "value": 15
          },
          {
            "name": "city funds",
            "value": -150
          }
        ],
        "moveTo": null
      },
      {
        "description": "A public health campaign against plastic use or for hygiene shows remarkable results, leading to a healthier city.",
        "resourceChanges": [
          {
            "name": "public trust",
            "value": 10
          },
          {
            "name": "urban resilience",
            "value": 10
          }
        ],
        "moveTo": null
      },
      {
        "description": "Due to efficient spending and higher than projected revenues, the city experiences an unexpected budget surplus!",
        "resourceChanges": [
          {
            "name": "city funds",
            "value": 300
          }
        ],
        "moveTo": null
      },
      {
        "description": "A successful local arts and culture festival celebrates Chennai's vibrant traditions, drawing crowds and boosting community spirit.",
        "resourceChanges": [
          {
            "name": "public trust",
            "value": 15
          },
          {
            "name": "city funds",
            "value": -50
          }
        ],
        "moveTo": null
      },
      {
        "description": "Your administration receives national recognition for transparent governance and citizen-centric policies.",
        "resourceChanges": [
          {
            "name": "public trust",
            "value": 30
          }
        ],
        "moveTo": null
      },
      {
        "description": "Urgent road repairs completed ahead of schedule, significantly improving traffic flow, safety, and public satisfaction.",
        "resourceChanges": [
          {
            "name": "urban resilience",
            "value": 10
          },
          {
            "name": "city funds",
            "value": -200
          }
        ],
        "moveTo": null
      },
      {
        "description": "Transformed a neglected urban space into a beautiful and functional public park, enhancing livability and community well-being.",
        "resourceChanges": [
          {
            "name": "public trust",
            "value": 20
          },
          {
            "name": "city funds",
            "value": -100
          }
        ],
        "moveTo": null
      }
    ],
    "footerSections": [
      {
        "title": "Rules",
        "content": "<ul><li><strong>Objective:</strong> Be the most successful Mayor by acquiring properties, managing city resources, and earning public trust. The game ends when a player goes bankrupt (any resource reaches 0).</li><li><strong>Gameplay:</strong> Roll the dice and move your token. Land on properties to acquire them or pay rent. Land on special spaces for events or taxes.</li><li><strong>Resources:</strong> Manage Public Trust, City Funds, and Urban Resilience. Keep them above zero!</li><li><strong>Winning:</strong> The last player remaining with all resources above zero wins.</li><li><strong>Bankruptcy:</strong> If any resource reaches 0, you lose and are declared bankrupt.</li></ul>"
      },
      {
        "title": "About",
        "content": "<p><strong>Chennai: City of Mayors</strong> is a strategic board game where players take on the challenging role of Chennai's Mayor. Navigate the vibrant landscape of this major Indian metropolis, making tough decisions to balance Public Trust, City Funds, and Urban Resilience.</p><p>From preparing for the monsoon to expanding the Metro and managing waste, every choice impacts your city's future. Will you prioritize economic development, heritage preservation, or environmental sustainability? Your leadership will define Chennai's destiny!</p>"
      }
    ]
  },
  {
    "id": "carbon-crawl-quest",
    "accent": "#5C8362",
    "name": "Carbon Crawl",
    "description": "Navigate a sustainable future while keeping costs, environmental concerns, and irreversibility in check.",
    "resources": [
      {
        "name": "Cost",
        "initial": 1000,
        "min": 0,
        "max": 2000,
        "color": "bg-blue-500"
      },
      {
        "name": "Environmental Concerns",
        "initial": 100,
        "min": 0,
        "max": 200,
        "color": "bg-green-500"
      },
      {
        "name": "Irreversibility",
        "initial": 0,
        "min": 0,
        "max": 200,
        "color": "bg-red-500"
      }
    ],
    "locations": [
      {
        "name": "Green Launch",
        "type": "START",
        "color": null,
        "description": "Start your journey to a sustainable future."
      },
      {
        "name": "Eco Market",
        "type": "PROPERTY",
        "color": "bg-yellow-600",
        "description": "Buy green products, pay rent."
      },
      {
        "name": "Carbon Tax",
        "type": "TAX",
        "color": null,
        "description": "Pay environmental tax for your emissions."
      },
      {
        "name": "Chance",
        "type": "CHANCE",
        "color": null,
        "description": "Turn of fate may alter your path."
      },
      {
        "name": "Solar Farm",
        "type": "PROPERTY",
        "color": "bg-yellow-600",
        "description": "Develop solar energy, increase environmental gain."
      },
      {
        "name": "Recycling Center",
        "type": "UTILITY",
        "color": null,
        "description": "Collect recycled resources."
      },
      {
        "name": "Wind Farm",
        "type": "PROPERTY",
        "color": "bg-green-600",
        "description": "Harness wind power for future."
      },
      {
        "name": "Community Chest",
        "type": "COMMUNITY_CHEST",
        "color": null,
        "description": "Community support or setback."
      },
      {
        "name": "Algae Farm",
        "type": "PROPERTY",
        "color": "bg-green-600",
        "description": "Grow algae to sequester CO2."
      },
      {
        "name": "Sustain Bottleneck",
        "type": "JAIL",
        "color": null,
        "description": "All unsustainable choices cost you time and resources."
      },
      {
        "name": "Rest Zone",
        "type": "FREE_PARKING",
        "color": null,
        "description": "Recharge and recover resources."
      },
      {
        "name": "Ozone Mission",
        "type": "PROPERTY",
        "color": "bg-blue-600",
        "description": "Focus on ozone recovery programs."
      },
      {
        "name": "Climate Conference",
        "type": "COMMUNITY_CHEST",
        "color": null,
        "description": "Global leaders discuss climate action."
      },
      {
        "name": "Water Crossing",
        "type": "UTILITY",
        "color": null,
        "description": "Utilize water resources wisely."
      },
      {
        "name": "Global Summit",
        "type": "PROPERTY",
        "color": "bg-red-600",
        "description": "Attend the global climate summit."
      },
      {
        "name": "Chance",
        "type": "CHANCE",
        "color": null,
        "description": "A twist may swing your resources."
      },
      {
        "name": "Carbon Sink",
        "type": "PROPERTY",
        "color": "bg-green-600",
        "description": "Invest in natural carbon sinks."
      },
      {
        "name": "Endangered Species",
        "type": "PROPERTY",
        "color": "bg-yellow-600",
        "description": "Protect biodiversity to boost environment."
      },
      {
        "name": "Non-Sustainable Detour",
        "type": "GO_TO_JAIL",
        "color": null,
        "description": "You've fallen off track, go to jail!"
      },
      {
        "name": "Carbon Credit",
        "type": "PROPERTY",
        "color": "bg-orange-600",
        "description": "Sell credits to reduce cost."
      }
    ],
    "jailPosition": 9,
    "scenarios": {
      "Eco Market": [
        {
          "id": "eco-market-0",
          "title": "Solar Surplus or Trade‑off",
          "description": "While trading at the Eco Market, you encounter a vendor offering a bulk discount on high‑efficiency solar panels, but the installation requires leasing a dedicated display area that locks you into a long‑term spot. You can also negotiate on the lease terms or offer a partnership with a local NGO to share the panels after the initial use and keep the market flexible for future innovations.",
          "choices": [
            {
              "text": "Buy 10 panels now at a 20% discount and pay upfront",
              "outcome": {
                "explanation": "You secure a substantial discount and get the panels immediately, saving costs on the long run but tying your resources to upfront cash.",
                "resourceChanges": [
                  {
                    "name": "cost",
                    "value": 200
                  },
                  {
                    "name": "environmental concerns",
                    "value": -50
                  },
                  {
                    "name": "irreversibility",
                    "value": 0
                  }
                ]
              }
            }
          ]
        }
      ]
    },
    "chanceCards": [
      {
        "description": "Solar Eclipse: A sudden solar flare increases your cost but boosts environmental concerns.",
        "resourceChanges": [
          {
            "name": "cost",
            "value": 100
          },
          {
            "name": "environmental concerns",
            "value": 10
          }
        ],
        "moveTo": null
      },
      {
        "description": "Oil Spill: A disaster rises your cost and irreversibility.",
        "resourceChanges": [
          {
            "name": "cost",
            "value": 200
          },
          {
            "name": "irreversibility",
            "value": 20
          }
        ],
        "moveTo": null
      },
      {
        "description": "Community Cleanup: Volunteers reduce your environmental concerns.",
        "resourceChanges": [
          {
            "name": "environmental concerns",
            "value": -15
          }
        ],
        "moveTo": null
      },
      {
        "description": "Wind Turbine Break: Pay maintenance cost.",
        "resourceChanges": [
          {
            "name": "cost",
            "value": 150
          }
        ],
        "moveTo": null
      },
      {
        "description": "Carbon Credits Sale: You earn money, reducing cost.",
        "resourceChanges": [
          {
            "name": "cost",
            "value": -300
          }
        ],
        "moveTo": null
      },
      {
        "description": "Reforestation Success: Increase environmental concerns, decrease irreversibility.",
        "resourceChanges": [
          {
            "name": "environmental concerns",
            "value": 20
          },
          {
            "name": "irreversibility",
            "value": -10
          }
        ],
        "moveTo": null
      }
    ],
    "communityChestCards": [
      {
        "description": "Government Grant: Reduce cost with funding.",
        "resourceChanges": [
          {
            "name": "cost",
            "value": -200
          }
        ],
        "moveTo": null
      },
      {
        "description": "Research Patent: Boost environmental concerns through innovation.",
        "resourceChanges": [
          {
            "name": "environmental concerns",
            "value": 15
          }
        ],
        "moveTo": null
      },
      {
        "description": "Legal Fine: Pay a fine, reducing cost, and harming environment.",
        "resourceChanges": [
          {
            "name": "cost",
            "value": 100
          },
          {
            "name": "environmental concerns",
            "value": -5
          }
        ],
        "moveTo": null
      },
      {
        "description": "Climate Award: Reduce irreversibility thanks to positive impact.",
        "resourceChanges": [
          {
            "name": "irreversibility",
            "value": -15
          }
        ],
        "moveTo": null
      }
    ],
    "footerSections": [
      {
        "title": "Rules",
        "content": "<ul><li>Roll the die and move your token the corresponding number of spaces.</li><li>Landing on a Property costs you rent, unless you own it.</li><li>Chance and Community Chest cards may increase or decrease your resources.</li><li>Pay taxes or fines on TAX squares.</li><li>Three visits to Jail (index 9) or landing on GO_TO_JAIL sends you to Jail unless you escape with a card.</li><li>First player to reduce Cost to 0 without any negative resource values wins.</li></ul>"
      },
      {
        "title": "About",
        "content": "<p>Carbon Crawl is a board game that teaches 20‑year‑old students about the economics of climate action. Manage your Cost, Environmental Concerns, and Irreversibility to build a sustainable future, while understanding how choices ripple through the ecosystem.</p>"
      }
    ]
  },
  {
    "id": "paws-&-progress_-city-strays-quest",
    "accent": "#75688F",
    "name": "Paws & Progress: City Strays",
    "description": "Navigate the urban landscape of an Indian city to balance community safety and animal welfare, fostering sustainable human-animal co-existence.",
    "resources": [
      {
        "name": "Community Safety",
        "initial": 100,
        "min": 0,
        "max": 200,
        "color": "bg-blue-500"
      },
      {
        "name": "Animal Welfare",
        "initial": 100,
        "min": 0,
        "max": 200,
        "color": "bg-green-500"
      },
      {
        "name": "Local Support",
        "initial": 100,
        "min": 0,
        "max": 200,
        "color": "bg-yellow-500"
      }
    ],
    "locations": [
      {
        "name": "START: City Dawn",
        "type": "START",
        "color": null,
        "description": "Begin your journey to create a harmonious urban ecosystem for all residents, human and animal."
      },
      {
        "name": "Old City Bazaar",
        "type": "PROPERTY",
        "color": "bg-red-600",
        "description": "A bustling market known for its stray dog presence. Requires careful management for coexistence."
      },
      {
        "name": "Incident Card",
        "type": "CHANCE",
        "color": null,
        "description": "Draw an 'Incident Card' and react to unexpected urban events affecting strays."
      },
      {
        "name": "Slumdog Sanctuary",
        "type": "PROPERTY",
        "color": "bg-red-600",
        "description": "A grassroots initiative providing temporary shelter and care for vulnerable dogs."
      },
      {
        "name": "Bureaucracy Blight",
        "type": "TAX",
        "color": null,
        "description": "Incur unexpected administrative overheads or fines for minor regulatory oversights."
      },
      {
        "name": "Animal Shelter Holding",
        "type": "JAIL",
        "color": null,
        "description": "Dogs are brought here for observation, treatment, or temporary shelter. Pay for their care."
      },
      {
        "name": "Urban Green Space",
        "type": "PROPERTY",
        "color": "bg-orange-600",
        "description": "A park or green belt where both humans and animals seek solace. Requires upkeep."
      },
      {
        "name": "Veterinary Lab",
        "type": "UTILITY",
        "color": null,
        "description": "Essential for disease diagnosis, vaccination drives, and scientific research."
      },
      {
        "name": "High-Rise Residential",
        "type": "PROPERTY",
        "color": "bg-orange-600",
        "description": "Modern living complexes with residents often concerned about stray dog presence."
      },
      {
        "name": "Community Action",
        "type": "COMMUNITY_CHEST",
        "color": null,
        "description": "Draw a 'Community Action' card and benefit from or contribute to local initiatives."
      },
      {
        "name": "Community Playground",
        "type": "PROPERTY",
        "color": "bg-orange-600",
        "description": "A vibrant public space where children and adults gather, requiring careful stray management."
      },
      {
        "name": "Dog Park & Training",
        "type": "PROPERTY",
        "color": "bg-yellow-600",
        "description": "A dedicated space for controlled interaction and behavior training for adopted dogs."
      },
      {
        "name": "Incident Card",
        "type": "CHANCE",
        "color": null,
        "description": "Draw an 'Incident Card' and react to unexpected urban events affecting strays."
      },
      {
        "name": "Public Awareness Campaign",
        "type": "PROPERTY",
        "color": "bg-yellow-600",
        "description": "A space to educate the public on responsible pet ownership and humane stray management."
      },
      {
        "name": "Community Spirit Hub",
        "type": "FREE_PARKING",
        "color": null,
        "description": "A place of peace and positive community collaboration. No immediate costs, just good vibes."
      },
      {
        "name": "Municipal Waste Hub",
        "type": "UTILITY",
        "color": null,
        "description": "Crucial for waste management, impacting stray dog scavenging and hygiene."
      },
      {
        "name": "Adoption & Rehabilitation Center",
        "type": "PROPERTY",
        "color": "bg-yellow-600",
        "description": "An event connecting abandoned animals with loving homes, reducing stray population."
      },
      {
        "name": "Community Action",
        "type": "COMMUNITY_CHEST",
        "color": null,
        "description": "Draw a 'Community Action' card and benefit from or contribute to local initiatives."
      },
      {
        "name": "Local Market Lane",
        "type": "PROPERTY",
        "color": "bg-red-600",
        "description": "A busy commercial street where interactions between humans and strays are frequent."
      },
      {
        "name": "Go to Pound",
        "type": "GO_TO_JAIL",
        "color": null,
        "description": "Encounter a situation that requires immediate intervention. Head straight to Animal Shelter Holding!"
      }
    ],
    "jailPosition": 5,
    "scenarios": {
      "Old City Bazaar": [
        {
          "id": "old-city-bazaar-0",
          "title": "Bazaar Barkers: A Coexistence Challenge",
          "description": "In the bustling Old City Bazaar, a group of stray dogs has taken to congregating around a popular food stall, hoping for scraps. While some vendors and customers feel sympathy, others are concerned about hygiene, potential nips, and the overall impression on visitors. The tension is rising, and shopkeepers are looking for a sustainable solution.",
          "choices": [
            {
              "text": "Collaborate with local animal welfare organizations to establish designated feeding spots away from the main stalls and organize a sterilization and vaccination drive for the bazaar's stray dogs.",
              "outcome": {
                "explanation": "This approach, based on successful community-led initiatives like those promoted by Stray Buddy, improves animal welfare by providing care and controlling the population humanely. It also enhances community safety by reducing disease transmission (rabies) and managing dog behavior, while fostering local support through active participation.",
                "resourceChanges": [
                  {
                    "name": "community safety",
                    "value": 1
                  },
                  {
                    "name": "animal welfare",
                    "value": 2
                  },
                  {
                    "name": "local support",
                    "value": 1
                  }
                ]
              }
            },
            {
              "text": "Contact the municipal authorities and advocate for the immediate capture and relocation of all stray dogs from the bazaar to an animal shelter outside the city.",
              "outcome": {
                "explanation": "While this might provide immediate relief for some, mass relocation of stray dogs is often impractical due to limited shelter capacity and can lead to stress and health issues for the animals. It can also erode local support if perceived as inhumane and may not be a long-term solution as new dogs may enter the area, or the relocated ones try to return.",
                "resourceChanges": [
                  {
                    "name": "community safety",
                    "value": 1
                  },
                  {
                    "name": "animal welfare",
                    "value": -1
                  },
                  {
                    "name": "local support",
                    "value": -1
                  }
                ]
              }
            }
          ]
        }
      ],
      "Slumdog Sanctuary": [
        {
          "id": "slumdog-sanctuary-0",
          "title": "The New Arrivals",
          "description": "A litter of adorable puppies has been discovered near the entrance of Slumdog Sanctuary. While some local children are excited, a few adults in the community express concerns about the growing number of dogs and potential health risks. The sanctuary needs to address these worries while ensuring the puppies' well-being and promoting harmonious coexistence.",
          "choices": [
            {
              "text": "Organize a community meeting to educate residents about responsible dog care, the benefits of sterilization and vaccination (ABC/ARV), and seek volunteers to help foster the puppies temporarily.",
              "outcome": {
                "explanation": "The community meeting helps address fears with facts about rabies prevention and population control through ABC/ARV. Local residents, understanding the humane approach, offer support, increasing local support and fostering a sense of shared responsibility for animal welfare and community safety. Puppies are vaccinated and sterilized when old enough.",
                "resourceChanges": [
                  {
                    "name": "community safety",
                    "value": 20
                  },
                  {
                    "name": "animal welfare",
                    "value": 25
                  },
                  {
                    "name": "local support",
                    "value": 30
                  }
                ]
              }
            },
            {
              "text": "Focus solely on finding immediate adoption homes for the puppies through online campaigns, aiming to rehome them quickly outside the immediate neighborhood.",
              "outcome": {
                "explanation": "While some puppies find homes, the rapid rehoming approach doesn't address the underlying community concerns about stray dog populations or educate residents on long-term solutions like ABC/ARV. Without local understanding and participation, new litters might continue to appear, and community fears may persist, impacting long-term safety and welfare.",
                "resourceChanges": [
                  {
                    "name": "community safety",
                    "value": 5
                  },
                  {
                    "name": "animal welfare",
                    "value": 10
                  },
                  {
                    "name": "local support",
                    "value": -10
                  }
                ]
              }
            }
          ]
        }
      ],
      "Urban Green Space": [
        {
          "id": "urban-green-space-0",
          "title": "The Park's Paws and People",
          "description": "The newly revitalized urban park has become a popular spot for both families and a growing community of stray dogs. While some visitors enjoy interacting with the friendly canines, others worry about potential safety issues, especially with children playing. A local resident welfare association meeting is being held to address these concerns and find a balanced solution for human-animal coexistence.",
          "choices": [
            {
              "text": "Advocate for a community-led 'Adopt, Vaccinate, and Sterilize' (AVS) program, coupled with designated feeding zones within the park, managed by volunteers.",
              "outcome": {
                "explanation": "Implementing a structured AVS program helps manage the dog population humanely, reduces health risks like rabies, and fosters responsible pet ownership. Designated feeding spots prevent scattered food and promote cleaner park spaces, while volunteer involvement strengthens local support and creates a harmonious environment. This approach aligns with Animal Birth Control (ABC) Rules in India.",
                "resourceChanges": [
                  {
                    "name": "community safety",
                    "value": 20
                  },
                  {
                    "name": "animal welfare",
                    "value": 25
                  },
                  {
                    "name": "local support",
                    "value": 15
                  }
                ]
              }
            },
            {
              "text": "Request the municipal corporation to relocate all stray dogs from the park to a distant animal shelter to prioritize public safety.",
              "outcome": {
                "explanation": "While this might offer a temporary sense of increased safety, relocating animals without addressing underlying issues can lead to new dog populations filling the void, or stress for the relocated animals. It can also cause distress among animal welfare advocates and may not be a sustainable long-term solution, straining local support if not handled with care. The Supreme Court has expressed concerns about simply relocating dogs without proper facilities or management.",
                "resourceChanges": [
                  {
                    "name": "community safety",
                    "value": 10
                  },
                  {
                    "name": "animal welfare",
                    "value": -15
                  },
                  {
                    "name": "local support",
                    "value": -10
                  }
                ]
              }
            }
          ]
        }
      ],
      "Veterinary Lab": [
        {
          "id": "veterinary-lab-0",
          "title": "The Community Vaccination Drive",
          "description": "The veterinary lab is spearheading a critical city-wide rabies vaccination drive for stray animals. The goal is to protect both animals and the community from this deadly disease, but resources and time are limited, requiring strategic decisions.",
          "choices": [
            {
              "text": "Focus on rapid, large-scale vaccination by deploying mobile units to cover as many areas as possible quickly.",
              "outcome": {
                "explanation": "This approach quickly increases overall vaccination coverage, significantly enhancing community safety and animal welfare by reducing rabies risk. However, the speed might limit in-depth community engagement and understanding.",
                "resourceChanges": [
                  {
                    "name": "community safety",
                    "value": 20
                  },
                  {
                    "name": "animal welfare",
                    "value": 15
                  },
                  {
                    "name": "local support",
                    "value": 5
                  }
                ]
              }
            },
            {
              "text": "Prioritize community engagement and education, conducting vaccination camps in local neighborhoods with public awareness sessions and volunteer training.",
              "outcome": {
                "explanation": "This approach fosters strong local support and long-term awareness about animal health, creating a sustainable model for future co-existence. While the initial vaccination rate might be slower, it builds lasting community partnership.",
                "resourceChanges": [
                  {
                    "name": "community safety",
                    "value": 10
                  },
                  {
                    "name": "animal welfare",
                    "value": 10
                  },
                  {
                    "name": "local support",
                    "value": 20
                  }
                ]
              }
            }
          ]
        }
      ],
      "High-Rise Residential": [
        {
          "id": "high-rise-residential-0",
          "title": "Community Canine Conundrum",
          "description": "A recent incident involving a stray dog barking aggressively at a child in the complex playground has stirred panic among residents. Parents are demanding immediate action to remove all stray dogs, while a few compassionate residents are advocating for their humane treatment. As a newly elected member of the Residents' Welfare Association (RWA), you must propose a solution that addresses both community safety and animal welfare.",
          "choices": [
            {
              "text": "Advocate for municipal authorities to immediately capture and relocate all stray dogs to a distant shelter, emphasizing resident safety.",
              "outcome": {
                "explanation": "While this choice addresses immediate safety concerns by removing the dogs from the premises, it strains animal welfare resources and may not be a sustainable long-term solution. Relocation often faces logistical challenges, and without addressing the root causes, new dogs might move into the vacated territory, a phenomenon known as the 'vacuum effect'. It also disregards the Animal Birth Control (ABC) Rules, 2023, which prioritize sterilization and return.",
                "resourceChanges": [
                  {
                    "name": "community safety",
                    "value": 2
                  },
                  {
                    "name": "animal welfare",
                    "value": -1
                  },
                  {
                    "name": "local support",
                    "value": -1
                  }
                ]
              }
            },
            {
              "text": "Propose a comprehensive Animal Birth Control (ABC) program for the complex's stray dogs, including sterilization, vaccination, and establishing designated feeding spots away from high-traffic areas, in collaboration with local animal welfare groups.",
              "outcome": {
                "explanation": "This approach promotes sustainable human-animal coexistence. Sterilization and vaccination reduce the population and health risks (like rabies), while designated feeding spots mitigate conflicts and territorial behavior. It requires more community involvement and collaboration with animal welfare organizations but fosters long-term harmony and aligns with the Animal Birth Control Rules, 2023.",
                "resourceChanges": [
                  {
                    "name": "community safety",
                    "value": 1
                  },
                  {
                    "name": "animal welfare",
                    "value": 2
                  },
                  {
                    "name": "local support",
                    "value": 1
                  }
                ]
              }
            }
          ]
        }
      ],
      "Community Playground": [
        {
          "id": "community-playground-0",
          "title": "Playtime with Paws",
          "description": "Children at the community playground are excited to play, but a group of friendly stray dogs has also made the playground their home, often resting on the swings or near the slide. Some parents are worried about the children's safety, while others regularly feed the dogs. The Resident Welfare Association (RWA) needs to find a balanced solution for coexistence.",
          "choices": [
            {
              "text": "Organize a community workshop on safe interaction, responsible feeding practices, and vaccination drives for the dogs.",
              "outcome": {
                "explanation": "The workshop helps educate residents, especially children, on how to safely interact with the dogs and encourages responsible feeding at designated spots. This leads to better community understanding and supports Animal Birth Control (ABC) and vaccination efforts, fostering long-term coexistence.",
                "resourceChanges": [
                  {
                    "name": "community safety",
                    "value": 1
                  },
                  {
                    "name": "animal welfare",
                    "value": 2
                  },
                  {
                    "name": "local support",
                    "value": 2
                  }
                ]
              }
            },
            {
              "text": "Request the municipal corporation to round up the dogs and relocate them to an animal shelter.",
              "outcome": {
                "explanation": "While initially increasing perceived safety, relocating the dogs might not be a sustainable solution as new strays could move into the area. It could also strain shelter resources and draw criticism from animal welfare advocates, potentially reducing local support.",
                "resourceChanges": [
                  {
                    "name": "community safety",
                    "value": 2
                  },
                  {
                    "name": "animal welfare",
                    "value": -1
                  },
                  {
                    "name": "local support",
                    "value": -1
                  }
                ]
              }
            }
          ]
        }
      ],
      "Dog Park & Training": [
        {
          "id": "dog-park-&-training-0",
          "title": "Pawsitive Beginnings: Community Adoption & Training Fair",
          "description": "The city's dog park is buzzing with excitement! The local animal welfare group, in partnership with the municipal corporation, is hosting a 'Pawsitive Beginnings' fair. This event aims to find loving homes for Indie puppies rescued from the streets and offer basic training tips for new adopters to ensure smooth integration into urban families. However, some residents are concerned about potential overcrowding and noise.",
          "choices": [
            {
              "text": "Prioritize controlled access and strict rules: Announce designated time slots for different activities and limit the number of attendees at any given moment. Emphasize immediate basic obedience training sessions for adopted dogs and mandatory pet parent registration.",
              "outcome": {
                "explanation": "The event is orderly and well-managed, reducing concerns about noise and overcrowding. While fewer impulse adoptions occur, those that do are from families who are truly committed and well-informed, leading to higher long-term success rates for adopted dogs. Community members appreciate the organized approach.",
                "resourceChanges": [
                  {
                    "name": "community safety",
                    "value": 2
                  },
                  {
                    "name": "animal welfare",
                    "value": 1
                  },
                  {
                    "name": "local support",
                    "value": 1
                  }
                ]
              }
            },
            {
              "text": "Promote open community engagement and interactive sessions: Encourage potential adopters to spend extended time with the puppies, offer free basic grooming and health check-ups, and highlight stories of successful Indie adoptions and their positive impact on families.",
              "outcome": {
                "explanation": "The lively atmosphere attracts many families, leading to a higher number of adoptions. The focus on interaction helps build stronger bonds between potential owners and puppies. While there might be some initial noise, the heartwarming stories and visible joy foster greater community empathy towards stray animals, improving local support for animal welfare initiatives.",
                "resourceChanges": [
                  {
                    "name": "animal welfare",
                    "value": 2
                  },
                  {
                    "name": "local support",
                    "value": 2
                  },
                  {
                    "name": "community safety",
                    "value": 1
                  }
                ]
              }
            }
          ]
        }
      ],
      "Public Awareness Campaign": [
        {
          "id": "public-awareness-campaign-0",
          "title": "The Community Dog Conundrum",
          "description": "At the public awareness campaign, people are gathering. You notice a group of parents expressing concerns about stray dogs in their neighborhood, particularly regarding safety and hygiene, despite local efforts for Animal Birth Control (ABC) and vaccination. Your task is to address their concerns effectively and promote understanding.",
          "choices": [
            {
              "text": "Explain how ABC and ARV programs make community dogs calmer, healthier, and safer, reducing risks and controlling population.",
              "outcome": {
                "explanation": "You successfully educated the parents about the scientific benefits of ABC and ARV, highlighting how these programs contribute to both animal well-being and community safety by creating a stable, healthier stray dog population. This increased their understanding and willingness to support such initiatives.",
                "resourceChanges": [
                  {
                    "name": "community safety",
                    "value": 10
                  },
                  {
                    "name": "animal welfare",
                    "value": 5
                  },
                  {
                    "name": "local support",
                    "value": 5
                  }
                ]
              }
            },
            {
              "text": "Suggest forming local \"Stray Buddy\" groups to create designated feeding spots and encourage humane interaction, fostering a sense of community ownership.",
              "outcome": {
                "explanation": "By emphasizing community involvement and humane interaction, you helped the parents see a proactive role they can play. Establishing feeding spots and local groups can lead to better monitoring of stray dogs and reduced conflict, as well-fed dogs are less likely to scavenge aggressively.",
                "resourceChanges": [
                  {
                    "name": "community safety",
                    "value": 5
                  },
                  {
                    "name": "animal welfare",
                    "value": 10
                  },
                  {
                    "name": "local support",
                    "value": 10
                  }
                ]
              }
            }
          ]
        }
      ],
      "Municipal Waste Hub": [
        {
          "id": "municipal-waste-hub-0",
          "title": "The Overwhelmed Waste Hub",
          "description": "At the city's main municipal waste hub, you observe a large number of stray dogs scavenging through unsegregated waste. This creates a challenging situation for both the sanitation workers and the dogs, as open waste can lead to hygiene issues and the dogs are at risk from ingesting harmful materials. The local community is concerned about both the cleanliness of the area and the welfare of the animals.",
          "choices": [
            {
              "text": "Advocate for better waste segregation and enclosed bins at the hub.",
              "outcome": {
                "explanation": "Improved waste management leads to a cleaner environment and reduces immediate health risks for the community by minimizing exposed waste. While stray dogs might initially struggle to find food, they will be less exposed to hazardous materials, promoting a safer environment for everyone in the long run. This also encourages the community to support more sustainable waste practices.",
                "resourceChanges": [
                  {
                    "name": "community safety",
                    "value": 20
                  },
                  {
                    "name": "animal welfare",
                    "value": 5
                  },
                  {
                    "name": "local support",
                    "value": 15
                  }
                ]
              }
            },
            {
              "text": "Partner with a local animal welfare organization to initiate an Animal Birth Control (ABC) and vaccination drive at the waste hub.",
              "outcome": {
                "explanation": "Initiating an ABC and vaccination drive directly addresses the root cause of stray dog overpopulation and reduces the risk of rabies, significantly improving both animal welfare and long-term community safety. This humane approach also strengthens local support from those who care for animals and recognize the benefits of population control.",
                "resourceChanges": [
                  {
                    "name": "animal welfare",
                    "value": 20
                  },
                  {
                    "name": "community safety",
                    "value": 10
                  },
                  {
                    "name": "local support",
                    "value": 10
                  }
                ]
              }
            }
          ]
        }
      ],
      "Adoption & Rehabilitation Center": [
        {
          "id": "adoption-&-rehabilitation-center-0",
          "title": "The Indie Dog Adoption Fair Dilemma",
          "description": "The Adoption & Rehabilitation Center is bustling with its special 'Indie Dog Adoption Fair,' aiming to find homes for wonderful Indian street dogs. However, a small group of local residents approaches you, expressing apprehension about the number of dogs and citing past issues with strays in their neighborhood. You need to balance promoting these deserving animals with addressing community safety concerns and maintaining local support.",
          "choices": [
            {
              "text": "Organize a community meeting to address concerns directly, offering information on responsible pet ownership, free training workshops for adopted dogs, and a helpline for new adopters. Emphasize the center's commitment to community safety.",
              "outcome": {
                "explanation": "By actively listening and providing practical solutions and support, you build strong trust with the local community. This reassurance increases their confidence in the center's operations, leading to greater long-term support and a safer environment for both residents and animals. More people become open to adoption.",
                "resourceChanges": [
                  {
                    "name": "community safety",
                    "value": 2
                  },
                  {
                    "name": "animal welfare",
                    "value": 1
                  },
                  {
                    "name": "local support",
                    "value": 2
                  }
                ]
              }
            },
            {
              "text": "Highlight the resilience, intelligence, and adaptability of Indie dogs through testimonials from successful adopters and expert talks. Focus on dispelling myths and showcasing their unique qualities, encouraging immediate adoption based on merit.",
              "outcome": {
                "explanation": "While directly championing Indie dogs educates many about their wonderful qualities, it may not immediately soothe the anxieties of those focused on past issues. Some residents might feel their specific concerns weren't fully addressed, potentially leading to slower initial growth in local support, though it can foster a stronger pro-Indie community over time.",
                "resourceChanges": [
                  {
                    "name": "community safety",
                    "value": 0
                  },
                  {
                    "name": "animal welfare",
                    "value": 2
                  },
                  {
                    "name": "local support",
                    "value": -1
                  }
                ]
              }
            }
          ]
        }
      ],
      "Local Market Lane": [
        {
          "id": "local-market-lane-0",
          "title": "The Market Lane Scavenger",
          "description": "In the bustling Local Market Lane, a persistent stray dog is often seen rummaging through overflowing garbage bins near a busy food stall. While some vendors are frustrated by the mess and potential health concerns, others in the community feel sympathetic towards the hungry animal, especially since the market generates a lot of food waste.",
          "choices": [
            {
              "text": "Organize with local shopkeepers to secure the waste bins and request the municipal corporation for more frequent waste collection.",
              "outcome": {
                "explanation": "Securing waste bins and improving waste collection helps keep the market clean and reduces potential health hazards for humans. However, this might make it harder for the stray dog to find food, requiring a more long-term solution for animal welfare.",
                "resourceChanges": [
                  {
                    "name": "community safety",
                    "value": 2
                  },
                  {
                    "name": "animal welfare",
                    "value": -1
                  },
                  {
                    "name": "local support",
                    "value": 1
                  }
                ]
              }
            },
            {
              "text": "Coordinate with local animal welfare volunteers to establish a designated, hygienic feeding spot away from the main thoroughfare, and initiate a community discussion about responsible food waste disposal.",
              "outcome": {
                "explanation": "Creating a designated feeding spot ensures the stray dog is fed without creating a mess in the market, fostering humane coexistence. Discussing responsible waste disposal also helps the overall environment in the long run. This requires community cooperation and commitment.",
                "resourceChanges": [
                  {
                    "name": "community safety",
                    "value": 1
                  },
                  {
                    "name": "animal welfare",
                    "value": 2
                  },
                  {
                    "name": "local support",
                    "value": 2
                  }
                ]
              }
            }
          ]
        }
      ]
    },
    "chanceCards": [
      {
        "description": "Rabies Scare! A reported case causes panic. Community Safety decreases.",
        "resourceChanges": [
          {
            "name": "community safety",
            "value": -20
          },
          {
            "name": "local support",
            "value": -10
          }
        ],
        "moveTo": null
      },
      {
        "description": "Successful Sterilization Drive! Many dogs spayed/neutered. Animal Welfare and Community Safety increase, but it cost resources.",
        "resourceChanges": [
          {
            "name": "animal welfare",
            "value": 30
          },
          {
            "name": "community safety",
            "value": 15
          },
          {
            "name": "local support",
            "value": -20
          }
        ],
        "moveTo": null
      },
      {
        "description": "Illegal Garbage Dumping. Leads to unsanitary conditions and attracts more strays. Community Safety and Animal Welfare decrease.",
        "resourceChanges": [
          {
            "name": "community safety",
            "value": -15
          },
          {
            "name": "animal welfare",
            "value": -10
          }
        ],
        "moveTo": null
      },
      {
        "description": "Festival Crowds. Dogs are stressed, but public sympathy brings in donations. Animal Welfare decreases, Local Support increases.",
        "resourceChanges": [
          {
            "name": "animal welfare",
            "value": -10
          },
          {
            "name": "local support",
            "value": 15
          }
        ],
        "moveTo": null
      },
      {
        "description": "Unexpected Philanthropist! A wealthy donor contributes significantly. Local Support increases.",
        "resourceChanges": [
          {
            "name": "local support",
            "value": 25
          }
        ],
        "moveTo": null
      },
      {
        "description": "Media Exposure: An animal cruelty case gains national attention. Animal Welfare and Community Safety decrease due to negative perception.",
        "resourceChanges": [
          {
            "name": "animal welfare",
            "value": -20
          },
          {
            "name": "community safety",
            "value": -15
          },
          {
            "name": "local support",
            "value": -10
          }
        ],
        "moveTo": null
      }
    ],
    "communityChestCards": [
      {
        "description": "Launch ABC (Animal Birth Control) Program! Significant impact on population control. Animal Welfare and Community Safety increase, but costs Local Support.",
        "resourceChanges": [
          {
            "name": "animal welfare",
            "value": 40
          },
          {
            "name": "community safety",
            "value": 25
          },
          {
            "name": "local support",
            "value": -30
          }
        ],
        "moveTo": null
      },
      {
        "description": "Fund Community Outreach. Educate residents on humane interactions. Local Support and Community Safety increase.",
        "resourceChanges": [
          {
            "name": "local support",
            "value": 20
          },
          {
            "name": "community safety",
            "value": 15
          }
        ],
        "moveTo": null
      },
      {
        "description": "Establish Adoption Camps. Successful adoptions boost Animal Welfare and Local Support.",
        "resourceChanges": [
          {
            "name": "animal welfare",
            "value": 25
          },
          {
            "name": "local support",
            "value": 15
          }
        ],
        "moveTo": null
      },
      {
        "description": "Improve Waste Management. Better garbage collection reduces stray food sources and improves hygiene. Community Safety and Animal Welfare increase, but costs Local Support.",
        "resourceChanges": [
          {
            "name": "community safety",
            "value": 20
          },
          {
            "name": "animal welfare",
            "value": 15
          },
          {
            "name": "local support",
            "value": -15
          }
        ],
        "moveTo": null
      },
      {
        "description": "Volunteer Drive! A surge of new volunteers boosts Local Support and helps directly with Animal Welfare efforts.",
        "resourceChanges": [
          {
            "name": "local support",
            "value": 25
          },
          {
            "name": "animal welfare",
            "value": 10
          }
        ],
        "moveTo": null
      },
      {
        "description": "Community Clean-up Day. Residents collaborate to clean public spaces. Boosts Community Safety and Local Support.",
        "resourceChanges": [
          {
            "name": "community safety",
            "value": 15
          },
          {
            "name": "local support",
            "value": 10
          }
        ],
        "moveTo": null
      }
    ],
    "footerSections": [
      {
        "title": "Rules",
        "content": "<ul><li><strong>Objective:</strong> Maintain a healthy balance of Community Safety, Animal Welfare, and Local Support resources. The game ends after a set number of rounds, or if any player's resource drops to 0. The player with the highest total resource score wins.</li><li><strong>Gameplay:</strong> Roll dice to move around the board. Land on 'Property' spaces to invest in initiatives. 'Incident Card' and 'Community Action' spaces require drawing a card with immediate resource impacts.</li><li><strong>Managing Resources:</strong> Every action, good or bad, affects your resources. Aim to keep all three above zero and growing!</li><li><strong>Jail (Animal Shelter Holding):</strong> If sent to 'Animal Shelter Holding', you must pay a fee or wait turns to be released.</li><li><strong>Winning:</strong> The game encourages long-term strategic thinking and balanced resource management over simple accumulation.</li></ul>"
      },
      {
        "title": "About",
        "content": "<strong>Paws & Progress: City Strays</strong> invites players to step into the shoes of urban planners and animal welfare advocates in a bustling Indian city. This educational board game highlights the complex, often challenging, yet ultimately rewarding task of managing stray dog populations. It moves beyond simple solutions, encouraging players to explore humane and sustainable strategies that balance public safety with the well-being of street animals. By managing Community Safety, Animal Welfare, and Local Support, players learn about interconnected challenges and the importance of community involvement in fostering a harmonious co-existence between humans and animals."
      }
    ]
  },
  {
    "id": "equity-&-etiquette_-the-vishaka-challenge-quest",
    "accent": "#8A6B4A",
    "name": "Equity & Etiquette: The Vishaka Challenge",
    "description": "Navigate the workplace, understand your rights and responsibilities, and build a safe environment guided by the Vishaka Guidelines.",
    "resources": [
      {
        "name": "Awareness",
        "initial": 100,
        "min": 0,
        "max": 200,
        "color": "bg-blue-500"
      },
      {
        "name": "Trust",
        "initial": 100,
        "min": 0,
        "max": 200,
        "color": "bg-green-500"
      },
      {
        "name": "Wellbeing",
        "initial": 100,
        "min": 0,
        "max": 200,
        "color": "bg-purple-500"
      }
    ],
    "locations": [
      {
        "name": "Onboarding Day",
        "type": "START",
        "color": null,
        "description": "Welcome to the company! Start your journey towards a respectful workplace."
      },
      {
        "name": "Policy Fundamentals",
        "type": "PROPERTY",
        "color": "bg-blue-600",
        "description": "Understanding the core of workplace conduct policies."
      },
      {
        "name": "Team Harmony Fund",
        "type": "COMMUNITY_CHEST",
        "color": null,
        "description": "Community support for building a cohesive and respectful team."
      },
      {
        "name": "Prevention Protocols",
        "type": "PROPERTY",
        "color": "bg-blue-600",
        "description": "Learning proactive steps to prevent harassment and discrimination."
      },
      {
        "name": "Missed Training Penalty",
        "type": "TAX",
        "color": null,
        "description": "Skipped a crucial awareness session. Pay the price in knowledge."
      },
      {
        "name": "HR Department",
        "type": "UTILITY",
        "color": null,
        "description": "Your first point of contact for guidance and support."
      },
      {
        "name": "Grievance Redressal Point",
        "type": "PROPERTY",
        "color": "bg-pink-600",
        "description": "A dedicated space for addressing concerns fairly and confidentially."
      },
      {
        "name": "Workplace Scenario Card",
        "type": "CHANCE",
        "color": null,
        "description": "Draw a card and face a realistic workplace situation."
      },
      {
        "name": "Internal Committee (IC)",
        "type": "PROPERTY",
        "color": "bg-pink-600",
        "description": "The body responsible for investigating and resolving complaints."
      },
      {
        "name": "Misconduct Allegation",
        "type": "GO_TO_JAIL",
        "color": null,
        "description": "An allegation has been made. Go to Reflective Corner."
      },
      {
        "name": "Reflective Corner",
        "type": "JAIL",
        "color": null,
        "description": "Time to reflect on guidelines and responsible behavior. (Jail)"
      },
      {
        "name": "Employee Feedback Channel",
        "type": "PROPERTY",
        "color": "bg-orange-600",
        "description": "Share your thoughts and contribute to a positive environment."
      },
      {
        "name": "Diversity & Inclusion Event",
        "type": "COMMUNITY_CHEST",
        "color": null,
        "description": "Participate in events celebrating our diverse workforce."
      },
      {
        "name": "Mentorship Program",
        "type": "PROPERTY",
        "color": "bg-orange-600",
        "description": "Connect with experienced colleagues for guidance and support."
      },
      {
        "name": "Legal Counsel Office",
        "type": "UTILITY",
        "color": null,
        "description": "For advice on complex legal aspects of workplace conduct."
      },
      {
        "name": "Bystander Intervention Training",
        "type": "PROPERTY",
        "color": "bg-red-600",
        "description": "Learn how to safely and effectively intervene in inappropriate situations."
      },
      {
        "name": "Workplace Incident Card",
        "type": "CHANCE",
        "color": null,
        "description": "Draw a card and deal with an unexpected workplace incident."
      },
      {
        "name": "Preventive Measures Taskforce",
        "type": "PROPERTY",
        "color": "bg-red-600",
        "description": "Contributing to continuous improvement of workplace safety policies."
      },
      {
        "name": "Reputational Damage Fine",
        "type": "TAX",
        "color": null,
        "description": "Actions have consequences. A lapse in judgment costs reputation."
      },
      {
        "name": "Positive Workplace Culture Day",
        "type": "FREE_PARKING",
        "color": null,
        "description": "A day to celebrate collective efforts in building a respectful and inclusive environment."
      }
    ],
    "jailPosition": 10,
    "scenarios": {
      "Policy Fundamentals": [
        {
          "id": "policy-fundamentals-0",
          "title": "The Unnoticed Policy Gap",
          "description": "You've just joined \"Policy Fundamentals,\" a company committed to a safe workplace. During an introductory session, you notice a senior manager making a series of comments that, while not overtly aggressive, create an uncomfortable atmosphere for a colleague. You recall hearing about workplace policies, but the company's internal portal seems to lack clear information on how to report such incidents or who constitutes the Internal Complaints Committee (ICC), which is a key body mandated by the Sexual Harassment of Women at Workplace (Prevention, Prohibition and Redressal) Act, 2013, stemming from the Vishaka Guidelines. The Supreme Court recently highlighted \"serious lapses\" in the enforcement of this Act across many organizations, urging immediate compliance. You wonder if this company is one of them.",
          "choices": [
            {
              "text": "Discreetly inquire with HR about the functioning and composition of the ICC and the official policy for addressing workplace misconduct.",
              "outcome": {
                "explanation": "By taking a proactive approach to understand the policy and the ICC's structure, you demonstrate awareness and contribute to a safer environment. You discover that while the company has a policy on paper, the ICC's members haven't been adequately trained or publicized, reflecting the \"serious lapses\" noted by the Supreme Court. Your inquiry prompts a review.",
                "resourceChanges": [
                  {
                    "name": "awareness",
                    "value": 2
                  },
                  {
                    "name": "trust",
                    "value": 1
                  },
                  {
                    "name": "wellbeing",
                    "value": 1
                  }
                ]
              }
            }
          ]
        }
      ]
    },
    "chanceCards": [
      {
        "description": "You proactively reported a potentially discriminatory remark. Your vigilance is rewarded!",
        "resourceChanges": [
          {
            "name": "awareness",
            "value": 20
          },
          {
            "name": "trust",
            "value": 10
          }
        ],
        "moveTo": null
      },
      {
        "description": "Missed an important update on recent policy changes. A lapse in your awareness.",
        "resourceChanges": [
          {
            "name": "awareness",
            "value": -15
          }
        ],
        "moveTo": null
      }
    ],
    "communityChestCards": [
      {
        "description": "Company-wide 'Speak Up' campaign launched. Everyone gains courage to report.",
        "resourceChanges": [
          {
            "name": "awareness",
            "value": 15
          },
          {
            "name": "trust",
            "value": 10
          }
        ],
        "moveTo": null
      },
      {
        "description": "Employee recognition for fostering an inclusive environment. Feel good and inspire others!",
        "resourceChanges": [
          {
            "name": "wellbeing",
            "value": 25
          },
          {
            "name": "trust",
            "value": 5
          }
        ],
        "moveTo": null
      }
    ],
    "footerSections": [
      {
        "title": "Rules",
        "content": "<strong>Objective:</strong> Navigate the workplace board, manage your resources (Awareness, Trust, Wellbeing), and learn about ethical conduct based on the Vishaka Guidelines. The player who best demonstrates understanding and maintains a positive impact on the workplace wins. <ul><li><strong>Movement:</strong> Roll the dice and move your token.</li><li><strong>Spaces:</strong> Land on 'Policy' spaces to acquire knowledge, 'Utility' for support, 'Tax' for penalties, and 'Card' spaces for unexpected events.</li><li><strong>Resources:</strong> Gain 'Awareness' by engaging with policies and training. Build 'Trust' through responsible actions and fostering a safe environment. Maintain 'Wellbeing' by contributing positively and seeking support.</li><li><strong>Going to Reflective Corner:</strong> If you land on 'Misconduct Allegation' or draw a card sending you there, you must reflect for a turn, losing some 'Wellbeing'.</li><li><strong>Bankruptcy:</strong> If any resource drops to 0, you lose the game, indicating a failure to uphold workplace standards.</li></ul>"
      },
      {
        "title": "About",
        "content": "This game is designed to introduce employees to the core principles and importance of the <strong>Vishaka Guidelines</strong>. These guidelines, laid down by the Supreme Court of India in 1997, were a landmark judgment to provide a framework for preventing sexual harassment of women in the workplace until a legislative act was enacted. They emphasize the employer's responsibility to provide a safe working environment and established the Internal Complaints Committee (ICC). The subsequent <strong>Sexual Harassment of Women at Workplace (Prevention, Prohibition and Redressal) Act, 2013</strong>, formalized these guidelines into law. Through interactive scenarios and resource management, 'Equity & Etiquette' aims to foster a deeper understanding of respectful conduct, grievance redressal mechanisms, and the collective responsibility in building an inclusive and safe professional environment for everyone. Our aim is to promote awareness and empower employees to contribute positively to workplace culture."
      }
    ]
  },
  {
    "id": "foodie-fun_-the-healthy-habits-game-quest",
    "accent": "#B08A3E",
    "name": "Foodie Fun: The Healthy Habits Game",
    "description": "Navigate the culinary world, balancing taste, health, and preparation time to nourish your family with wholesome food choices.",
    "resources": [
      {
        "name": "Taste",
        "initial": 150,
        "min": 0,
        "max": 300,
        "color": "bg-purple-500"
      },
      {
        "name": "Health",
        "initial": 150,
        "min": 0,
        "max": 300,
        "color": "bg-green-500"
      },
      {
        "name": "Time",
        "initial": 100,
        "min": 0,
        "max": 200,
        "color": "bg-blue-500"
      }
    ],
    "locations": [
      {
        "name": "Family Kitchen Prep",
        "type": "START",
        "color": null,
        "description": "Start your journey towards a healthier family diet. Collect your initial resources as you pass by or land here."
      },
      {
        "name": "Morning Munchies",
        "type": "PROPERTY",
        "color": "bg-red-500",
        "description": "A quick and delicious option to start the day right. Invest in nutritious breakfast choices."
      },
      {
        "name": "Fruity Breakfast Bar",
        "type": "PROPERTY",
        "color": "bg-red-500",
        "description": "Load up on essential vitamins and fiber with a delightful fruit-filled breakfast."
      },
      {
        "name": "Nutrition Nudge",
        "type": "CHANCE",
        "color": null,
        "description": "Draw a card that offers a 'Nutrition Nudge' or a tricky food challenge."
      },
      {
        "name": "Sensible Sandwich Spot",
        "type": "PROPERTY",
        "color": "bg-blue-500",
        "description": "Craft a balanced and satisfying lunch without compromising on health or flavor."
      },
      {
        "name": "Grocery Bill Shock!",
        "type": "TAX",
        "color": null,
        "description": "Unexpected price increases at the grocery store. Pay up!"
      },
      {
        "name": "Time-Out Table",
        "type": "JAIL",
        "color": null,
        "description": "Sent here for a 'Time-Out' from making poor food choices. Lose a turn unless you pay a 'Taste' or 'Time' penalty."
      }
    ],
    "jailPosition": 6,
    "scenarios": {
      "Morning Munchies": [
        {
          "id": "morning-munchies-0",
          "title": "The Hectic Morning Dilemma",
          "description": "It's a chaotic weekday morning, and time is of the essence before school and work. Your children are asking for breakfast, and you have two distinct options: a colorful, sugary cereal that's quick and easy, or a more substantial, healthier oatmeal that requires a few extra minutes of preparation.",
          "choices": [
            {
              "text": "Serve the sugary, kid-friendly cereal.",
              "outcome": {
                "explanation": "You opt for the sugary cereal. The kids are thrilled with the familiar taste and vibrant colors, gobbling it down quickly. While breakfast was a breeze, you know it wasn't the most nutritious start to their day.",
                "resourceChanges": [
                  {
                    "name": "taste",
                    "value": 2
                  },
                  {
                    "name": "health",
                    "value": -3
                  },
                  {
                    "name": "time",
                    "value": 2
                  }
                ]
              }
            }
          ]
        }
      ]
    },
    "chanceCards": [],
    "communityChestCards": [],
    "footerSections": []
  },
  {
    "id": "metro-master_-urban-transit-challenge-quest",
    "accent": "#4C7C89",
    "name": "Metro Master: Urban Transit Challenge",
    "description": "Navigate the bustling public transit networks of Urban India, balancing time, money, and safety to become the ultimate commuter!",
    "resources": [
      {
        "name": "Rupees",
        "initial": 1500,
        "min": 0,
        "max": 3000,
        "color": "bg-green-500"
      },
      {
        "name": "Minutes",
        "initial": 180,
        "min": 0,
        "max": 360,
        "color": "bg-blue-500"
      },
      {
        "name": "Safety Score",
        "initial": 100,
        "min": 0,
        "max": 200,
        "color": "bg-yellow-500"
      }
    ],
    "locations": [
      {
        "name": "START: City Central Station",
        "type": "START",
        "color": null,
        "description": "Your daily commute begins! Collect initial resources as you pass."
      },
      {
        "name": "Local Auto-Rickshaw Stand",
        "type": "PROPERTY",
        "color": "bg-amber-800",
        "description": "A convenient, but sometimes unreliable, local ride. Essential for last-mile connectivity."
      },
      {
        "name": "Urban Life Events",
        "type": "COMMUNITY_CHEST",
        "color": null,
        "description": "Unexpected events and community opportunities within the city."
      }
    ],
    "jailPosition": 8,
    "scenarios": {},
    "chanceCards": [],
    "communityChestCards": [],
    "footerSections": []
  }
];
