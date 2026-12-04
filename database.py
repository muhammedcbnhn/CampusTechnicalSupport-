
from sqlalchemy import create_engine, text
from sqlalchemy.engine import URL

connection_url = URL.create(
    "mssql+pyodbc",
    host=r".\SQLEXPRESS",
    database="KampusTeknikDestek",
    query={
        "driver": "ODBC Driver 18 for SQL Server",
        "Trusted_Connection": "yes",
        "Encrypt": "yes",
        "TrustServerCertificate": "yes"
    }
)

engine = create_engine(
    connection_url,
    pool_pre_ping=True
)

if __name__ == "__main__":
    with engine.connect() as connection:
        result = connection.execute(
            text("SELECT DB_NAME()")
        )
        print("Baglanti basarili:", result.scalar())
