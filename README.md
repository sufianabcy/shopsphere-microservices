# ShopSphere: E-Commerce Microservices

An e-commerce backend built as **Spring Boot microservices** with Spring Cloud. It has users with JWT login and roles, a product catalog, and orders. The services find each other through **Eureka**, are reached through an **API Gateway**, call each other with **OpenFeign**, are load-balanced with **Spring Cloud LoadBalancer**, and are protected by a **Resilience4j circuit breaker**. A small **React** frontend sits on top, and the whole stack runs with one `docker compose up`.

[![Docker images](https://github.com/sufianabcy/shopsphere-microservices/actions/workflows/docker-publish.yml/badge.svg)](https://github.com/sufianabcy/shopsphere-microservices/actions/workflows/docker-publish.yml)
[![Docker Hub](https://img.shields.io/badge/Docker%20Hub-littleslup%2Fshopsphere--*-2496ed?logo=docker&logoColor=white)](https://hub.docker.com/u/littleslup)
![Java](https://img.shields.io/badge/Java-21-orange)
![Spring Boot](https://img.shields.io/badge/Spring%20Boot-4.1-brightgreen)
![Spring Cloud](https://img.shields.io/badge/Spring%20Cloud-Eureka%20%7C%20Gateway%20%7C%20OpenFeign-brightgreen)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-blue)
![React](https://img.shields.io/badge/React-18-61dafb)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ed)

---

## Architecture

```mermaid
flowchart LR
    UI[React frontend<br/>nginx :3000] -->|/api/* + Bearer JWT| GW[API Gateway :8000]
    GW -->|lb://UserService| US[UserService :8001<br/>JWT auth + roles]
    GW -->|lb://ProductService| PS[ProductService x2 :8002]
    GW -->|lb://OrderService| OS[OrderService :8003]

    US -->|Feign + LoadBalancer<br/>+ CircuitBreaker| PS
    US -->|Feign| OS
    OS -->|Feign, forwards JWT| US
    OS -->|Feign| PS

    EU[(Eureka :8761)] -. registry .- GW
    EU -. registry .- US
    EU -. registry .- PS
    EU -. registry .- OS

    US --- DB1[(userdb)]
    PS --- DB2[(productdb)]
    OS --- DB3[(orderdb)]
```

**Placing an order:** the client calls `POST /order/add` through the gateway. OrderService calls **UserService** (Feign, with the caller's JWT forwarded by a request interceptor) to check the user, then calls **ProductService** to get the price. It computes the total and saves the order in its own database.

**Listing products as a user:** `GET /user/allproducts` makes UserService call ProductService through a load-balanced Feign client. The call is wrapped in a **circuit breaker**, so if ProductService is down the fallback returns an empty list instead of an error.

---

## Technologies and patterns

| Area | What is used | Where / how |
|---|---|---|
| **Microservices** | Spring Boot 4.1, Java 21 | 5 independently deployable apps, each with its own `pom.xml` and Dockerfile |
| **Service discovery** | Netflix Eureka | `EurekaServer` on `:8761`. Services register by name, and no service hard-codes another's host or port |
| **API Gateway** | Spring Cloud Gateway (WebMVC) | `ApiGateway` on `:8000`. Path-based routes `/user/**`, `/product/**`, `/order/**` |
| **Load balancing** | Spring Cloud LoadBalancer (round robin) | Gateway routes use `lb://ServiceName`, and Feign clients are load-balanced. Docker Compose runs **2 ProductService replicas**, and `GET /product/instance` shows which one answered |
| **Service-to-service communication** | Spring Cloud OpenFeign | `UserService → ProductService, OrderService` and `OrderService → UserService, ProductService` |
| **Fault tolerance** | Resilience4j circuit breaker | `@CircuitBreaker(name = "ProductService", fallbackMethod = ...)` on UserService's product call (sliding window 5, 50% failure threshold, 10s open state, health indicator) |
| **Authentication** | Spring Security + JWT (jjwt 0.11.5) | Stateless sessions, BCrypt-hashed passwords, HS256-signed tokens with a `role` claim and expiry, and a custom `JwtFilter` that validates the Bearer token |
| **Authorization** | Role-based access control | `ADMIN`, `MANAGER` and `USER` roles with `@PreAuthorize`. JSON 401 for a missing or invalid token, 403 for the wrong role |
| **Token propagation** | Feign `RequestInterceptor` | `FeignConfig` in OrderService copies the incoming `Authorization` header onto its Feign call to the secured UserService |
| **Persistence** | Spring Data JPA, Hibernate, PostgreSQL 16 | **Database per service**: `userdb`, `productdb`, `orderdb` |
| **Validation and errors** | Jakarta Bean Validation, `@RestControllerAdvice` | Field-level messages (email, 10-digit phone, positive price and quantity) and consistent JSON error bodies |
| **API docs** | springdoc-openapi | Swagger UI at `/swagger-ui.html` on each service |
| **Observability** | Spring Boot Actuator | `/actuator/health` (including the circuit breaker state) and `/actuator/info` |
| **Containerization** | Docker multi-stage builds, Docker Compose | Maven build stage → JRE runtime as a non-root user, health checks, startup ordering, one Postgres with an init script |
| **CI/CD** | GitHub Actions, Docker Hub | Every push to `main` builds all 6 images in parallel (matrix) for `linux/amd64` and `linux/arm64` and pushes them to Docker Hub tagged `latest` and the commit SHA, with layer caching |
| **Frontend** | React 18, Vite, nginx | Login and sign-up, product catalog with ordering, my orders, an admin/manager panel (add products, users list, live load balancer check) |
| **Configuration** | Environment variables | Database credentials, JWT secret and Eureka URL come from env vars or `.env`, with local defaults |

---

## Services

| Service | Port | Responsibility | Database |
|---|---|---|---|
| **EurekaServer** | 8761 | Service registry | – |
| **ApiGateway** | 8000 | Single entry point, routing, load balancing | – |
| **UserService** | 8001 | Users, login and JWT, roles; aggregates products and orders over Feign | `userdb` |
| **ProductService** | 8002 | Product catalog CRUD | `productdb` |
| **OrderService** | 8003 | Orders: validates the user and product over Feign, calculates the total | `orderdb` |

---

## Running it

### Option 0: Pull the published images (no build)

The [GitHub Actions workflow](.github/workflows/docker-publish.yml) publishes every service to Docker Hub ([hub.docker.com/u/littleslup](https://hub.docker.com/u/littleslup)):

| Image |
|---|
| [`littleslup/shopsphere-eureka-server`](https://hub.docker.com/r/littleslup/shopsphere-eureka-server) |
| [`littleslup/shopsphere-api-gateway`](https://hub.docker.com/r/littleslup/shopsphere-api-gateway) |
| [`littleslup/shopsphere-user-service`](https://hub.docker.com/r/littleslup/shopsphere-user-service) |
| [`littleslup/shopsphere-product-service`](https://hub.docker.com/r/littleslup/shopsphere-product-service) |
| [`littleslup/shopsphere-order-service`](https://hub.docker.com/r/littleslup/shopsphere-order-service) |
| [`littleslup/shopsphere-frontend`](https://hub.docker.com/r/littleslup/shopsphere-frontend) |

```bash
git clone https://github.com/sufianabcy/shopsphere-microservices.git
cd shopsphere-microservices
docker compose pull
docker compose up -d --no-build
```

### Option 1: Docker Compose (recommended)

```bash
git clone https://github.com/sufianabcy/shopsphere-microservices.git
cd shopsphere-microservices
cp .env.example .env          # optional: set your own JWT_SECRET / DB password
docker compose up --build
```

| URL | What |
|---|---|
| http://localhost:3000 | React frontend. Sign up as `ADMIN` or `MANAGER` to add products, or as `USER` to shop |
| http://localhost:8000 | API Gateway |
| http://localhost:8761 | Eureka dashboard: 2 PRODUCT-SERVICE instances |

Give the services about 30 seconds after startup to register with Eureka and refresh their load balancer caches.

### Option 2: Run locally (IDE / Maven)

1. Start PostgreSQL on `localhost:5432` (default user `postgres` / `root`) and create `userdb`, `productdb` and `orderdb`.
2. Start `EurekaServer`, then `ApiGateway`, `UserService`, `ProductService` and `OrderService`:
   ```bash
   cd EurekaServer && ./mvnw spring-boot:run
   ```
3. Start the frontend:
   ```bash
   cd frontend && npm install && npm run dev   # http://localhost:5173
   ```

To see load balancing locally, start a second ProductService on another port:

```bash
cd ProductService && ./mvnw spring-boot:run -Dspring-boot.run.arguments=--server.port=8012
```

Then call `GET localhost:8000/product/instance` a few times.

---

## API quick tour

All calls go through the gateway on `:8000`.

```bash
# Register and log in (the response includes the JWT and the user id)
curl -X POST localhost:8000/user/add -H 'Content-Type: application/json' \
  -d '{"name":"Priya","email":"priya@shop.com","password":"pass123","contact":"9123456780","role":"USER"}'
curl -X POST localhost:8000/user/login -H 'Content-Type: application/json' \
  -d '{"email":"priya@shop.com","password":"pass123"}'

# Add a product
curl -X POST localhost:8000/product/add -H 'Content-Type: application/json' \
  -d '{"name":"Wireless Mouse","category":"Electronics","price":799,"quantity":50}'

# Browse products through UserService (Feign + circuit breaker)
curl localhost:8000/user/allproducts -H "Authorization: Bearer $TOKEN"

# Place an order (OrderService → UserService with the forwarded JWT, → ProductService for the price)
curl -X POST localhost:8000/order/add -H 'Content-Type: application/json' -H "Authorization: Bearer $TOKEN" \
  -d '{"userId":2,"productId":1,"quantity":2}'

# My orders (UserService → OrderService)
curl "localhost:8000/user/displayordersbyuserid?userid=2" -H "Authorization: Bearer $TOKEN"

# Load balancing: the instance alternates between the replicas
curl localhost:8000/product/instance
```

| Endpoint | Access | Description |
|---|---|---|
| `POST /user/add`, `POST /user/login` | public | Register / log in |
| `GET /user/allproducts` | ADMIN, MANAGER, USER | Products via Feign + circuit breaker |
| `GET /user/displayordersbyuserid?userid=` | ADMIN, MANAGER, USER | Orders of a user via Feign |
| `GET /user/display/{id}` | ADMIN, MANAGER, USER | One user |
| `PUT /user/update/{id}` | ADMIN, MANAGER | Update a user |
| `GET /user/displayall`, `DELETE /user/delete/{id}` | ADMIN | Manage users |
| `POST /product/add`, `GET /product/displayall`, `PUT /product/update/{id}`, `DELETE /product/delete/{id}` | – | Product CRUD |
| `POST /order/add`, `GET /order/displayall`, `GET /order/display/{id}`, `PUT /order/update/{id}`, `DELETE /order/delete/{id}` | – | Order CRUD |

---

## Possible next steps

- Validate the JWT at the gateway (or in ProductService and OrderService), so product and order writes need a token as well.
- Take the user id for orders from the token instead of the request body.
- Reduce product stock when an order is placed.
- Replace the live-database repository tests with Testcontainers.

---

## Project structure

```
shopsphere-microservices/
├── EurekaServer/        # service registry
├── ApiGateway/          # Spring Cloud Gateway
├── UserService/         # users, JWT, roles, Feign clients + circuit breaker
├── ProductService/      # product catalog
├── OrderService/        # orders, Feign clients with JWT forwarding
├── frontend/            # React + Vite, served by nginx in Docker
├── docker/postgres/     # creates one database per service
├── .github/workflows/   # CI/CD: build and push images to Docker Hub
├── docker-compose.yml
└── .env.example
```

Each service follows the same layering: `controller → service → repository → entity`, with `dto`, `client` (Feign), `configuration`, `security` and `exception` packages.

---

## License

MIT. See [LICENSE](LICENSE).
