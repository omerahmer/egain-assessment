# eGain Take-Home Assessment

## Setup and installation

1. Install the project packages by running `npm install`
2. Create the environment file by running `cp .env.example .env`
3. Optional: Add an OpenAI API key to `.env`:  `OPENAI_API_KEY=your_key_here`
4. Start the application by running `npm run dev`
5. Open [http://localhost:3000](http://localhost:3000)

Without an API key, the page shows `Guided mode`. Select the buttons and enter
the budget, screen size, and battery life as numbers. Select `No preference`
when screen size or battery life does not matter.

## My approach:

I divided the chatbot into three main parts. I used OpenAI to read the
customer's message and extract seven preferences: product type, use case,
budget, operating system, minimum screen size, minimum battery life, and
priority. If a preference is missing, such as screen size, the chatbot asks
for it.

I wrote a finite-state machine (FSM) to validate this information and control
the conversation. I kept it simple with two states. COLLECTING asks for missing
preferences, handles invalid input, and shows recommendations. END closes the
chat or sends the customer to an agent. After results appear, the customer can
change a preference and get new results. The FSM applies each hard filter as
soon as it receives the value. If no products remain, it returns early and
offers preference changes. Invalid retries repeat the same preference and only
escalate after the third failure for that preference.

I limited OpenAI's role to understanding customer input. It returns structured
data, but it cannot change the FSM state, write chatbot replies, create
products, or change catalog information. I made these parts deterministic so
that the chatbot follows the approved flow.

I made the server stateless. The browser sends the current FSM state,
preferences, and retry count with each message. The server validates this data
before it advances the chatbot, so it does not need to store customer sessions.

The OpenAI API key is optional. Without a key, the chatbot uses buttons and
numeric input. Both modes use the same FSM and catalog.

Finally, I created a catalog of 25 real products. It contains five Windows
computers, five Mac computers, five ChromeOS computers, five Android phones,
and five iPhones. The catalog uses numeric screen size and battery life fields
for filtering. Each result links to that product's official page. The prices
and specifications are sample data because the chatbot does not connect to a
live store.

## Screenshots and examples

### Start of chat

The chatbot introduces itself and provides the first guided choices.

![Start of the product advisor chatbot](docs/screenshots/beginning.png)

### Product results

The chatbot shows every product that matches the customer's preferences.

![Matching Android product recommendations](docs/screenshots/results.png)

### Changing a preference

The customer can change a preference and receive updated recommendations.

![Changing the OS preference after receiving recommendations](docs/screenshots/change_pref.png)

### Invalid OS input

The chatbot explains that the OS is invalid and asks for the same input again.

![Invalid OS input and retry message](docs/screenshots/invalid_input.png)

## Flowchart
```mermaid
flowchart TB
    START(["Open chatbot"]) --> COLLECTING["COLLECTING<br/>Ask for missing preferences"]
    COLLECTING --> MODE{"OpenAI available?"}
    MODE -- "Yes" --> AI["Extract preferences from the message"]
    MODE -- "No" --> GUIDED["Read a guided choice or number"]
    AI --> VALID{"Input valid and compatible?"}
    GUIDED --> VALID

    VALID -- "No" --> ERROR["Explain the error<br/>Ask for the same input again"]
    ERROR --> RETRY{"Third invalid attempt<br/>for this preference?"}
    RETRY -- "No" --> COLLECTING
    RETRY -- "Yes" --> AGENT["Offer an agent"]

    VALID -- "Yes" --> FILTER["Apply all known hard filters:<br/>type, OS, budget, screen size,<br/>and battery life"]
    FILTER --> MATCH{"Any products remain?"}
    MATCH -- "No" --> NONE["Say: No products match<br/>Offer preference changes"]
    NONE -- "Change preferences" --> COLLECTING
    NONE -- "Agent" --> AGENT
    NONE -- "End chat" --> END

    MATCH -- "Yes" --> COMPLETE{"Seven preferences complete?"}
    COMPLETE -- "No" --> COLLECTING
    COMPLETE -- "Yes" --> RANK["Rank the remaining products"]
    RANK --> RESULTS["Show all matching products<br/>with product links"]
    RESULTS --> NEXT{"What next?"}
    NEXT -- "Change preferences" --> COLLECTING
    NEXT -- "End chat" --> END(["END"])
    NEXT -- "Agent" --> AGENT
    AGENT --> END
```
