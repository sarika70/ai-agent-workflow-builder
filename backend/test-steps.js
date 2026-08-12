require("dotenv").config({ override: true });

const { GraphQLClient, gql } = require("graphql-request");

const client = new GraphQLClient(
  process.env.HASURA_GRAPHQL_ENDPOINT,
  {
    headers: {
      "x-hasura-admin-secret": process.env.HASURA_ADMIN_SECRET,
    },
  }
);

const query = gql`
  query GetWorkflowSteps {
    workflow_steps(
      where: {
        workflow_id: {
          _eq: "ef66e7a2-dfb4-46fd-bf7f-8bb092977c92"
        }
      }
      order_by: {
        position: asc
      }
    ) {
      id
      workflow_id
      name
      position
      type
      config
    }
  }
`;

async function test() {
  try {
    const data = await client.request(query);

    console.log(JSON.stringify(data, null, 2));
  } catch (error) {
    console.error("ERROR:");
    console.error(error.message);
  }
}

test();