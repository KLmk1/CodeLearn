#include <iostream>
using namespace std;
int main()
{int a,b,c,n,i,j,k,s=0;
cin>>a>>b>>c>>n;
for (i=0;i<=n/a;i++)
for (j=0;j<=n/b;j++)
for (k=0;k<=n/c;k++)
{
if (n==(i*a+j*b+k*c))
cout<<i<<" "<<j<<" "<<k<<endl;
if (n==(i*a+j*b+k*c))
s++; }
cout<<s;
}
