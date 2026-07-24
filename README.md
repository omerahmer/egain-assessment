# eGain Take-Home Assessment

## Setup and installation

1. Install the project packages by running `npm install`
2. Create the environment file by running `cp .env.example .env`
3. Optional: Add an OpenAI API key to `.env`:  `OPENAI_API_KEY=your_key_here`
4. Start the application by running `npm run dev`:
5. Open [http://localhost:3000](http://localhost:3000)

Without an API key, the page shows `Guided mode`. Select the buttons and enter the budget as a number.

## My approach:

I divided the chatbot into **three** main parts. I used OpenAI to read the customer’s natural language message and extract preferences which are: product type, budget, operating system, use case, and priority. I wrote a finite-state machine (FSM) to validate this information and control the conversation, which also does not allow the LLM to hallucinate answers or take improper turns in conversations. I also created a fixed product catalog that filters and ranks the matching products.

I chose to keep the FSM simple by using only two states. The COLLECTING state asks for missing preferences and handles invalid input. The END state shows the matching products or sends the customer to an agent.

I limited OpenAI’s role to understanding customer input. It returns structured data, but it cannot change the FSM state, write chatbot replies, create products, or change catalog information. I made these parts deterministic so that the chatbot follows the approved flow.

The OpenAI API key is optional so that even without a key, the chatbot is usable by way of pre-selected buttons and entering a number budget.

I created a catalog of 25 sample products. It contains five Windows computers, five Mac computers, five ChromeOS computers, five Android phones, and five iPhones. I used sample prices and specifications because the chatbot does not connect to a live store.

## Screenshots and examples

### Start of chat

> TODO: Add a screenshot of the first chatbot message and the first choices.

### Product results

> TODO: Add a screenshot that shows matching product cards.

### Successful chat

> TODO: Add a short example chat that ends with matching products.

### Invalid input (OS that doesn't exist)

> TODO: Add a short example that shows an invalid input and the retry message.
>

## Flowchart
```mermaid
flowchart TB
    START(["Open chatbot"]) --> COLLECTING["COLLECTING<br/>Ask for missing preferences"]
    COLLECTING --> MODE{"OpenAI available?"}
    MODE -- "Yes" --> AI["Extract preferences from the message"]
    MODE -- "No" --> GUIDED["Use guided choices"]
    AI --> VALID{"Input valid and compatible?"}
    GUIDED --> VALID

    VALID -- "No" --> ERROR["Explain the error<br/>Ask for the same input again"]
    ERROR --> RETRY{"Third invalid attempt?"}
    RETRY -- "No" --> COLLECTING
    RETRY -- "Yes" --> AGENT["Offer an agent"]

    VALID -- "Yes" --> COMPLETE{"Preferences complete?"}
    COMPLETE -- "No" --> COLLECTING
    COMPLETE -- "Yes" --> FILTER["Filter and rank the catalog"]

    FILTER --> MATCH{"Matches found?"}
    MATCH -- "No" --> NONE["Say: No products match<br/>Offer preference changes"]
    NONE -- "Change preferences" --> COLLECTING
    NONE -- "Agent" --> AGENT

    MATCH -- "Yes" --> RESULTS["Show all matching products"]
    RESULTS --> END(["END"])
    AGENT --> END
```


